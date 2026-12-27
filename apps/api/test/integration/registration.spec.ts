import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/common/http/configure-app.js';
import { PrismaService } from '../../src/database/prisma.service.js';
import { hashToken } from '../../src/modules/authentication/auth-token.js';
import { verifyPassword } from '../../src/modules/authentication/password.js';
import { testConfig } from '../support/test-config.js';
import { resetRateLimits } from './support/auth-client.js';
import { type CapturedEmail, countEmails, waitForEmail } from './support/mailpit.js';

// Registrasi dan verifikasi email lewat HTTP nyata (api-endpoints.md, DEC-035, DEC-049, IB-10–12),
// dengan PostgreSQL finora_test dan Mailpit.

let app: NestExpressApplication;
let prisma: PrismaService;
let baseUrl: string;

beforeAll(async () => {
  const config = testConfig();
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule.register(config)],
  }).compile();
  app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app, config);
  await app.listen(0, '127.0.0.1');
  baseUrl = `${await app.getUrl()}/api/v1`;
  prisma = app.get(PrismaService);
});

afterAll(() => app.close());
beforeEach(() => resetRateLimits(app));

const PASSWORD = 'kata sandi yang panjang';

function uniqueEmail(): string {
  return `reg-${randomUUID()}@example.test`;
}

function post(path: string, body: unknown): Promise<Response> {
  return fetch(`${baseUrl}${path}`, {
    method: 'POST',
    // Request yang mengubah state wajib membawa Origin = WEB_ORIGIN (IB-08).
    headers: { 'content-type': 'application/json', origin: 'http://localhost:3000' },
    body: JSON.stringify(body),
  });
}

function register(email: string, overrides: Record<string, unknown> = {}): Promise<Response> {
  return post('/auth/register', { email, password: PASSWORD, displayName: 'Budi', ...overrides });
}

function confirm(token: string, password = PASSWORD): Promise<Response> {
  return post('/auth/email-verification/confirm', { token, password });
}

function tokenFrom(email: CapturedEmail): string {
  const match = /#token=([A-Za-z0-9_-]+)/.exec(email.Text);
  if (!match?.[1]) {
    throw new Error('No token link in email');
  }
  return match[1];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function problem(
  response: Response,
): Promise<{ code: string; errors?: Record<string, string[]> }> {
  expect(response.headers.get('content-type')).toContain('application/problem+json');
  return (await response.json()) as { code: string; errors?: Record<string, string[]> };
}

describe('POST /auth/register: new email', () => {
  it('creates an unverified user and emails a verification link whose token is stored hashed', async () => {
    const email = uniqueEmail();
    const before = Date.now();

    const response = await register(`  ${email.toUpperCase()} `, {
      displayName: '  Budi Santoso  ',
    });

    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user.displayName).toBe('Budi Santoso');
    expect(user.emailVerifiedAt).toBeNull();
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    await expect(verifyPassword(user.passwordHash, PASSWORD)).resolves.toBe(true);

    const message = await waitForEmail(email);
    expect(message.Subject).toContain('Verifikasi');
    const token = tokenFrom(message);
    expect(message.Text).toContain(`http://localhost:3000/verify-email#token=${token}`);

    const tokens = await prisma.authToken.findMany({ where: { userId: user.id } });
    expect(tokens).toHaveLength(1);
    const [stored] = tokens;
    expect(stored?.purpose).toBe('EMAIL_VERIFICATION');
    expect(stored?.tokenHash).toBe(hashToken(token));
    expect(stored?.email).toBe(email);
    // Berlaku 24 jam (IB-12).
    const ttl = (stored?.expiresAt.getTime() ?? 0) - before;
    expect(ttl).toBeGreaterThan(24 * 3600_000 - 60_000);
    expect(ttl).toBeLessThanOrEqual(24 * 3600_000 + 60_000);
  });

  it('does not create a session', async () => {
    const email = uniqueEmail();
    const response = await register(email);
    expect(response.status).toBe(204);
    expect(response.headers.get('set-cookie')).toBeNull();
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0);
  });
});

describe('POST /auth/register: existing email (DEC-049)', () => {
  it('answers exactly like a new email, changes nothing, and notifies the owner instead', async () => {
    const email = uniqueEmail();
    await register(email);
    await waitForEmail(email);
    const original = await prisma.user.findUniqueOrThrow({ where: { email } });

    const response = await register(email.toUpperCase(), {
      password: 'kata sandi penyerang lain',
      displayName: 'Penyerang',
    });

    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    expect(await prisma.user.count({ where: { email } })).toBe(1);
    const after = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(after.passwordHash).toBe(original.passwordHash);
    expect(after.displayName).toBe('Budi');
    expect(await prisma.authToken.count({ where: { userId: original.id } })).toBe(1);

    await expect.poll(() => countEmails(email)).toBe(2);
    const latest = await waitForEmail(email);
    expect(latest.Subject).not.toContain('Verifikasi');
    expect(latest.Text).toContain('Budi');
    expect(latest.Text).not.toContain('Penyerang');
    expect(latest.Text).toContain('http://localhost:3000/forgot-password');
    expect(latest.Text).not.toContain('#token=');
  });

  it('treats concurrent registrations of the same email as one new and the rest existing', async () => {
    const email = uniqueEmail();

    // Tiga = batas registrasi per email per jam (IB-14).
    const responses = await Promise.all(Array.from({ length: 3 }, () => register(email)));

    expect(responses.map((r) => r.status)).toEqual([204, 204, 204]);
    expect(await prisma.user.count({ where: { email } })).toBe(1);
    // Satu email verifikasi dan dua pemberitahuan akun sudah ada.
    await expect.poll(() => countEmails(email)).toBe(3);
  });
});

describe('POST /auth/register: validation', () => {
  it.each([
    ['password shorter than 12 characters', { password: 'pendek12345' }, 'password'],
    ['password longer than 128 characters', { password: 'a'.repeat(129) }, 'password'],
    ['blank displayName after trim', { displayName: '   ' }, 'displayName'],
    ['displayName longer than 100 characters', { displayName: 'a'.repeat(101) }, 'displayName'],
    ['invalid email', { email: 'bukan-email' }, 'email'],
    // 261 karakter dengan label domain yang masing-masing valid (maksimal 63).
    [
      'email longer than 254 characters',
      { email: `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(63)}.test` },
      'email',
    ],
  ])('rejects %s', async (_label, overrides, field) => {
    const response = await register(uniqueEmail(), overrides);
    expect(response.status).toBe(400);
    const body = await problem(response);
    expect(body.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(body.errors ?? {})).toEqual([field]);
  });

  it('accepts a 12-character password with no composition rules', async () => {
    const email = uniqueEmail();
    expect((await register(email, { password: 'abcdefghijkl' })).status).toBe(204);
  });

  it('rejects a password equal to the email and creates nothing', async () => {
    const email = uniqueEmail();
    const response = await register(email, { password: email.toUpperCase() });
    expect(response.status).toBe(400);
    const body = await problem(response);
    expect(body.errors).toEqual({ password: ['Password must not be the same as the email'] });
    expect(await prisma.user.count({ where: { email } })).toBe(0);
  });

  it('rejects unknown fields', async () => {
    const response = await register(uniqueEmail(), { isEmailVerified: true });
    expect(response.status).toBe(400);
    expect((await problem(response)).errors).toHaveProperty('isEmailVerified');
  });
});

describe('POST /auth/email-verification/confirm', () => {
  async function registeredWithToken(): Promise<{ email: string; token: string }> {
    const email = uniqueEmail();
    await register(email);
    return { email, token: tokenFrom(await waitForEmail(email)) };
  }

  it('verifies the email once and does not log in', async () => {
    const { email, token } = await registeredWithToken();

    const response = await confirm(token);

    expect(response.status).toBe(204);
    expect(response.headers.get('set-cookie')).toBeNull();
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user.emailVerifiedAt).toBeInstanceOf(Date);
    // Token terpakai langsung dihapus (DEC-055).
    expect(await prisma.authToken.count({ where: { tokenHash: hashToken(token) } })).toBe(0);
  });

  it('keeps the link usable after a wrong password (DEC-056)', async () => {
    const { email, token } = await registeredWithToken();

    const wrong = await confirm(token, 'password orang lain');

    expect(wrong.status).toBe(400);
    expect(await problem(wrong)).toMatchObject({
      code: 'VALIDATION_ERROR',
      errors: { password: ['Password is incorrect'] },
    });
    expect((await prisma.user.findUniqueOrThrow({ where: { email } })).emailVerifiedAt).toBeNull();
    expect((await confirm(token)).status).toBe(204);
  });

  it('requires a password', async () => {
    const { token } = await registeredWithToken();

    const response = await post('/auth/email-verification/confirm', { token });

    expect(response.status).toBe(400);
    expect((await problem(response)).errors).toHaveProperty('password');
  });

  it('allows 5 attempts per link per 15 minutes (DEC-056)', async () => {
    const { token } = await registeredWithToken();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await confirm(token, 'password orang lain')).status).toBe(400);
    }

    const blocked = await confirm(token);

    expect(blocked.status).toBe(429);
    // Tautan lain tidak ikut terblokir.
    const other = await registeredWithToken();
    expect((await confirm(other.token)).status).toBe(204);
  });

  it('cannot be completed by the owner of an address someone else registered', async () => {
    const email = uniqueEmail();
    await register(email, { password: 'password milik orang lain' });
    const token = tokenFrom(await waitForEmail(email));

    // Pemilik email mengklik tautan, tetapi tidak tahu password pendaftarnya.
    const attempt = await confirm(token, 'tebakan pemilik email');
    expect(attempt.status).toBe(400);
    expect((await problem(attempt)).errors).toHaveProperty('password');

    expect((await prisma.user.findUniqueOrThrow({ where: { email } })).emailVerifiedAt).toBeNull();
    const login = await post('/auth/login', { email, password: 'password milik orang lain' });
    expect(login.status).toBe(401);
  });

  it('rejects reuse of a token with the same generic error', async () => {
    const { token } = await registeredWithToken();
    expect((await confirm(token)).status).toBe(204);

    const reused = await confirm(token);

    expect(reused.status).toBe(400);
    expect(await problem(reused)).toMatchObject({
      code: 'VALIDATION_ERROR',
      errors: { token: ['Token is invalid or expired'] },
    });
  });

  it('accepts a token only once when it is confirmed concurrently', async () => {
    const { token } = await registeredWithToken();
    const statuses = (await Promise.all([confirm(token), confirm(token), confirm(token)])).map(
      (r) => r.status,
    );
    expect(statuses.filter((s) => s === 204)).toHaveLength(1);
    expect(statuses.filter((s) => s === 400)).toHaveLength(2);
  });

  it('rejects an expired token and leaves the email unverified', async () => {
    const { email, token } = await registeredWithToken();
    await prisma.authToken.update({
      where: { tokenHash: hashToken(token) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const response = await confirm(token);

    expect(response.status).toBe(400);
    expect((await problem(response)).errors).toEqual({ token: ['Token is invalid or expired'] });
    expect((await prisma.user.findUniqueOrThrow({ where: { email } })).emailVerifiedAt).toBeNull();
  });

  it('rejects an unknown token', async () => {
    const response = await confirm('A'.repeat(43));
    expect(response.status).toBe(400);
    expect((await problem(response)).errors).toEqual({ token: ['Token is invalid or expired'] });
  });

  it('does not accept a password-reset token as a verification token', async () => {
    const { email } = await registeredWithToken();
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const resetToken = 'reset-token-value-that-is-long-enough-000000';
    await prisma.authToken.create({
      data: {
        userId: user.id,
        purpose: 'PASSWORD_RESET',
        tokenHash: hashToken(resetToken),
        email,
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });

    expect((await confirm(resetToken)).status).toBe(400);
    expect((await prisma.user.findUniqueOrThrow({ where: { email } })).emailVerifiedAt).toBeNull();
  });
});

describe('POST /auth/email-verification/resend', () => {
  function resend(email: string): Promise<Response> {
    return post('/auth/email-verification/resend', { email });
  }

  it('sends a new link and invalidates the previous one for an unverified account', async () => {
    const email = uniqueEmail();
    await register(email);
    const oldToken = tokenFrom(await waitForEmail(email));

    const response = await resend(` ${email.toUpperCase()} `);

    expect(response.status).toBe(204);
    await expect.poll(() => countEmails(email)).toBe(2);
    const newToken = tokenFrom(await waitForEmail(email));
    expect(newToken).not.toBe(oldToken);

    expect((await confirm(oldToken)).status).toBe(400);
    expect((await confirm(newToken)).status).toBe(204);
  });

  it('keeps a single active token when resend is requested concurrently', async () => {
    const email = uniqueEmail();
    await register(email);
    await waitForEmail(email);

    await Promise.all([resend(email), resend(email), resend(email)]);
    // Token dan email dibuat setelah respons.
    await expect.poll(() => countEmails(email)).toBe(4);

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(
      await prisma.authToken.count({
        where: {
          userId: user.id,
          purpose: 'EMAIL_VERIFICATION',
          expiresAt: { gt: new Date() },
        },
      }),
    ).toBe(1);
    // Token lama dihapus saat token baru dibuat (DEC-055).
    expect(await prisma.authToken.count({ where: { userId: user.id } })).toBe(1);
  });

  it('answers 204 and sends nothing for a verified account', async () => {
    const email = uniqueEmail();
    await register(email);
    expect((await confirm(tokenFrom(await waitForEmail(email)))).status).toBe(204);

    const response = await resend(email);

    expect(response.status).toBe(204);
    await sleep(500);
    expect(await countEmails(email)).toBe(1);
  });

  it('answers 204 and sends nothing for an unknown email', async () => {
    const email = uniqueEmail();

    const response = await resend(email);

    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    await sleep(500);
    expect(await countEmails(email)).toBe(0);
  });

  it('validates the email field', async () => {
    const response = await resend('bukan-email');
    expect(response.status).toBe(400);
    expect(Object.keys((await problem(response)).errors ?? {})).toEqual(['email']);
  });
});
