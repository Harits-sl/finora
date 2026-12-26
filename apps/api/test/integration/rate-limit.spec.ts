import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hashPassword } from '../../src/modules/authentication/password.js';
import { testConfig } from '../support/test-config.js';
import {
  problemOf,
  resetRateLimits,
  startTestApp,
  type TestApp,
  type TestSession,
} from './support/auth-client.js';
import { countEmails } from './support/mailpit.js';

// Rate limit lewat HTTP nyata (IB-13–15 dan amandemen IB-14). Semua request test datang dari
// 127.0.0.1, sehingga batas per IP dapat diuji langsung; hitungan direset sebelum setiap test.

const PASSWORD = 'kata sandi yang benar';
const MINUTE_S = 60;
const HOUR_S = 3600;

let t: TestApp;
let passwordHash: string;

beforeAll(async () => {
  t = await startTestApp(testConfig());
  passwordHash = await hashPassword(PASSWORD);
});

afterAll(() => t.close());
beforeEach(() => resetRateLimits(t.app));

function uniqueEmail(): string {
  return `rl-${randomUUID()}@example.test`;
}

async function createUser(options: { verified?: boolean } = {}): Promise<{
  id: string;
  email: string;
}> {
  const email = uniqueEmail();
  const user = await t.prisma.user.create({
    data: {
      email,
      displayName: 'Budi',
      passwordHash,
      emailVerifiedAt: options.verified === false ? null : new Date(),
    },
  });
  return { id: user.id, email };
}

function post(app: TestApp, path: string, body: unknown, headers?: Record<string, string>) {
  return app.request('POST', path, { body, headers });
}

/** Mengirim `count` request berurutan dan mengembalikan status masing-masing. */
async function statuses(count: number, send: (index: number) => Promise<Response>) {
  const result: number[] = [];
  for (let index = 0; index < count; index++) {
    result.push((await send(index)).status);
  }
  return result;
}

async function expectRateLimited(response: Response, windowSeconds: number): Promise<void> {
  expect(response.status).toBe(429);
  expect((await problemOf(response)).code).toBe('RATE_LIMITED');
  const retryAfter = Number(response.headers.get('retry-after'));
  expect(retryAfter).toBeGreaterThan(windowSeconds - 10);
  expect(retryAfter).toBeLessThanOrEqual(windowSeconds);
}

describe('POST /auth/login', () => {
  it('allows 5 attempts per email and IP, then blocks even the correct password', async () => {
    const { email } = await createUser();

    const failed = await statuses(5, () =>
      post(t, '/auth/login', { email, password: 'kata sandi yang salah' }),
    );
    expect(failed).toEqual([401, 401, 401, 401, 401]);

    const blocked = await post(t, '/auth/login', { email, password: PASSWORD });
    await expectRateLimited(blocked, 15 * MINUTE_S);
    expect(blocked.headers.getSetCookie()).toEqual([]);
  });

  it('counts case and whitespace variants of an email as the same email', async () => {
    const { email } = await createUser();
    const variants = [email, email.toUpperCase(), ` ${email} `, `  ${email.toUpperCase()}`, email];

    await statuses(5, (index) => post(t, '/auth/login', { email: variants[index], password: 'x' }));

    expect((await post(t, '/auth/login', { email, password: PASSWORD })).status).toBe(429);
  });

  it('does not let one blocked email block another email from the same IP', async () => {
    const blockedUser = await createUser();
    const otherUser = await createUser();
    await statuses(6, () => post(t, '/auth/login', { email: blockedUser.email, password: 'x' }));

    const response = await post(t, '/auth/login', { email: otherUser.email, password: PASSWORD });

    expect(response.status).toBe(200);
  });

  it('allows 50 attempts per IP across different emails, then blocks (IB-14 amendment)', async () => {
    const attempts = await statuses(50, () =>
      post(t, '/auth/login', { email: uniqueEmail(), password: 'x' }),
    );
    expect(attempts.every((status) => status === 401)).toBe(true);

    const { email } = await createUser();
    await expectRateLimited(
      await post(t, '/auth/login', { email, password: PASSWORD }),
      15 * MINUTE_S,
    );
  }, 30_000);
});

describe('POST /auth/register', () => {
  const body = (email: string) => ({ email, password: PASSWORD, displayName: 'Budi' });

  it('allows 5 registrations per IP per hour', async () => {
    const accepted = await statuses(5, () => post(t, '/auth/register', body(uniqueEmail())));
    expect(accepted).toEqual([204, 204, 204, 204, 204]);

    const email = uniqueEmail();
    await expectRateLimited(await post(t, '/auth/register', body(email)), HOUR_S);
    expect(await t.prisma.user.count({ where: { email } })).toBe(0);
  });

  it('allows 3 registrations per email per hour (DEC-049)', async () => {
    const email = uniqueEmail();
    expect(await statuses(3, () => post(t, '/auth/register', body(email)))).toEqual([
      204, 204, 204,
    ]);

    await expectRateLimited(await post(t, '/auth/register', body(email.toUpperCase())), HOUR_S);
  });
});

describe.each([
  ['POST /auth/email-verification/resend', '/auth/email-verification/resend', false],
  ['POST /auth/password/forgot', '/auth/password/forgot', true],
])('%s', (_label, path, verified) => {
  it('allows 3 requests per email per hour and creates no token once blocked', async () => {
    const user = await createUser({ verified });
    expect(await statuses(3, () => post(t, path, { email: user.email }))).toEqual([204, 204, 204]);

    // Token baru menghapus yang lama (DEC-055), sehingga selalu tersisa satu.
    // Permintaan reset diproses setelah respons terkirim; tunggu ketiga emailnya.
    await expect.poll(() => countEmails(user.email)).toBe(3);
    const before = await t.prisma.authToken.findMany({ where: { userId: user.id } });
    expect(before).toHaveLength(1);
    await expectRateLimited(await post(t, path, { email: user.email }), HOUR_S);
    // Request yang diblokir tidak sampai ke service: tokennya tidak diganti.
    expect(await t.prisma.authToken.findMany({ where: { userId: user.id } })).toEqual(before);
  });

  it('allows 10 requests per IP per hour across different emails', async () => {
    const accepted = await statuses(10, () => post(t, path, { email: uniqueEmail() }));
    expect(accepted.every((status) => status === 204)).toBe(true);

    await expectRateLimited(await post(t, path, { email: uniqueEmail() }), HOUR_S);
  });
});

it('keeps separate counters for forgot password and resend verification', async () => {
  const user = await createUser({ verified: false });
  await statuses(4, () => post(t, '/auth/password/forgot', { email: user.email }));

  const response = await post(t, '/auth/email-verification/resend', { email: user.email });

  expect(response.status).toBe(204);
});

describe('POST /auth/password/change', () => {
  const change = (session: TestSession) =>
    t.request('POST', '/auth/password/change', {
      session,
      body: { currentPassword: 'kata sandi yang salah', newPassword: 'kata sandi yang baru' },
    });

  it('allows 5 attempts per user per 15 minutes (IB-14 amendment)', async () => {
    const user = await createUser();
    const session = await t.login(user.email, PASSWORD);
    expect(await statuses(5, () => change(session))).toEqual([400, 400, 400, 400, 400]);

    await expectRateLimited(await change(session), 15 * MINUTE_S);

    // Batas per pengguna: pengguna lain dari IP yang sama tidak terpengaruh.
    const other = await createUser();
    expect((await change(await t.login(other.email, PASSWORD))).status).toBe(400);
  });

  it('counts per user, not per session', async () => {
    const user = await createUser();
    const first = await t.login(user.email, PASSWORD);
    const second = await t.login(user.email, PASSWORD);
    await statuses(5, () => change(first));

    expect((await change(second)).status).toBe(429);
  });
});

describe('authenticated endpoints', () => {
  it('allow 300 requests per user per minute, then block that user only', async () => {
    const user = await createUser();
    const session = await t.login(user.email, PASSWORD);

    // Per batch 50: 300 koneksi serentak melebihi backlog socket di sebagian OS.
    const codes: number[] = [];
    for (let batch = 0; batch < 6; batch++) {
      const responses = await Promise.all(
        Array.from({ length: 50 }, () => t.request('GET', '/auth/me', { session })),
      );
      codes.push(...responses.map((response) => response.status));
    }
    expect(codes).toHaveLength(300);
    expect(codes.every((status) => status === 200)).toBe(true);

    await expectRateLimited(await t.request('GET', '/auth/me', { session }), MINUTE_S);

    const other = await createUser();
    const otherSession = await t.login(other.email, PASSWORD);
    expect((await t.request('GET', '/auth/me', { session: otherSession })).status).toBe(200);
  }, 30_000);
});

describe('client IP behind a reverse proxy (IB-15)', () => {
  const registerFrom = (app: TestApp, ip: string) =>
    post(
      app,
      '/auth/register',
      { email: uniqueEmail(), password: PASSWORD, displayName: 'Budi' },
      { 'x-forwarded-for': ip },
    );

  it('ignores X-Forwarded-For when no proxy is trusted, so it cannot bypass the IP limit', async () => {
    await statuses(5, (index) => registerFrom(t, `203.0.113.${index + 1}`));

    expect((await registerFrom(t, '203.0.113.99')).status).toBe(429);
  });

  it('counts the client IP from X-Forwarded-For when the proxy is trusted', async () => {
    const proxied = await startTestApp(testConfig({ trustProxy: ['loopback'] }));
    try {
      await statuses(5, () => registerFrom(proxied, '203.0.113.1'));

      expect((await registerFrom(proxied, '203.0.113.1')).status).toBe(429);
      expect((await registerFrom(proxied, '203.0.113.2')).status).toBe(204);
    } finally {
      await proxied.close();
    }
  });
});
