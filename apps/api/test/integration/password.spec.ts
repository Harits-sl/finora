import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hashToken } from '../../src/modules/authentication/auth-token.js';
import { hashPassword, verifyPassword } from '../../src/modules/authentication/password.js';
import { testConfig } from '../support/test-config.js';
import {
  problemOf,
  resetRateLimits,
  startTestApp,
  type TestApp,
  type TestSession,
} from './support/auth-client.js';
import { type CapturedEmail, countEmails, waitForEmail } from './support/mailpit.js';

// Lupa, reset, dan ganti password lewat HTTP nyata (api-endpoints.md, DEC-035, IB-05, IB-10–12),
// dengan PostgreSQL finora_test dan Mailpit.

const OLD_PASSWORD = 'kata sandi yang lama';
const NEW_PASSWORD = 'kata sandi yang baru';
const HOUR = 3600_000;

let t: TestApp;
let oldPasswordHash: string;

beforeAll(async () => {
  t = await startTestApp(testConfig());
  oldPasswordHash = await hashPassword(OLD_PASSWORD);
});

afterAll(() => t.close());
beforeEach(() => resetRateLimits(t.app));

async function createUser(
  options: { verified?: boolean } = {},
): Promise<{ id: string; email: string }> {
  const email = `pwd-${randomUUID()}@example.test`;
  const user = await t.prisma.user.create({
    data: {
      email,
      displayName: 'Budi',
      passwordHash: oldPasswordHash,
      emailVerifiedAt: options.verified === false ? null : new Date(),
    },
  });
  return { id: user.id, email };
}

function tokenFrom(email: CapturedEmail): string {
  const match = /#token=([A-Za-z0-9_-]+)/.exec(email.Text);
  if (!match?.[1]) {
    throw new Error('No token link in email');
  }
  return match[1];
}

function forgot(email: string): Promise<Response> {
  return t.request('POST', '/auth/password/forgot', { body: { email } });
}

function reset(token: string, newPassword = NEW_PASSWORD): Promise<Response> {
  return t.request('POST', '/auth/password/reset', { body: { token, newPassword } });
}

function change(session: TestSession | undefined, currentPassword: string, newPassword: string) {
  return t.request('POST', '/auth/password/change', {
    session,
    body: { currentPassword, newPassword },
  });
}

async function resetTokenFor(email: string): Promise<string> {
  expect((await forgot(email)).status).toBe(204);
  return tokenFrom(await waitForEmail(email));
}

async function storedHash(userId: string): Promise<string> {
  return (await t.prisma.user.findUniqueOrThrow({ where: { id: userId } })).passwordHash;
}

async function meStatus(session: TestSession): Promise<number> {
  return (await t.request('GET', '/auth/me', { session })).status;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('POST /auth/password/forgot', () => {
  it('emails a reset link whose token is stored hashed and valid for 1 hour', async () => {
    const user = await createUser();
    const before = Date.now();

    const response = await forgot(` ${user.email.toUpperCase()} `);

    expect(response.status).toBe(204);
    const message = await waitForEmail(user.email);
    const token = tokenFrom(message);
    expect(message.Text).toContain(`http://localhost:3000/reset-password#token=${token}`);
    const stored = await t.prisma.authToken.findUniqueOrThrow({
      where: { tokenHash: hashToken(token) },
    });
    expect(stored.userId).toBe(user.id);
    expect(stored.purpose).toBe('PASSWORD_RESET');
    const ttl = stored.expiresAt.getTime() - before;
    expect(ttl).toBeGreaterThan(HOUR - 60_000);
    expect(ttl).toBeLessThanOrEqual(HOUR + 60_000);
  });

  it('also serves an account whose email is not verified (DEC-035)', async () => {
    const user = await createUser({ verified: false });
    expect((await forgot(user.email)).status).toBe(204);
    await waitForEmail(user.email);
  });

  it('answers 204 and sends nothing for an unknown email', async () => {
    const email = `nobody-${randomUUID()}@example.test`;
    const response = await forgot(email);
    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    await sleep(500);
    expect(await countEmails(email)).toBe(0);
  });

  it('invalidates the previous reset link when a new one is requested', async () => {
    const user = await createUser();
    const first = await resetTokenFor(user.email);
    expect((await forgot(user.email)).status).toBe(204);
    await expect.poll(() => countEmails(user.email)).toBe(2);
    const second = tokenFrom(await waitForEmail(user.email));

    expect((await reset(first)).status).toBe(400);
    expect((await reset(second)).status).toBe(204);
  });
});

describe('POST /auth/password/reset', () => {
  it('replaces the password and revokes every session (api-endpoints.md)', async () => {
    const user = await createUser();
    const sessionA = await t.login(user.email, OLD_PASSWORD);
    const sessionB = await t.login(user.email, OLD_PASSWORD);
    const token = await resetTokenFor(user.email);

    const response = await reset(token);

    expect(response.status).toBe(204);
    expect(await meStatus(sessionA)).toBe(401);
    expect(await meStatus(sessionB)).toBe(401);
    await expect(verifyPassword(await storedHash(user.id), NEW_PASSWORD)).resolves.toBe(true);
    expect(
      (
        await t.request('POST', '/auth/login', {
          body: { email: user.email, password: OLD_PASSWORD },
        })
      ).status,
    ).toBe(401);
    await t.login(user.email, NEW_PASSWORD);
  });

  it('verifies the email of an unverified account, so it can log in (DEC-035)', async () => {
    const user = await createUser({ verified: false });
    const token = await resetTokenFor(user.email);

    expect((await reset(token)).status).toBe(204);

    const stored = await t.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(stored.emailVerifiedAt).toBeInstanceOf(Date);
    await t.login(user.email, NEW_PASSWORD);
  });

  it('accepts a token only once, also when used concurrently', async () => {
    const user = await createUser();
    const token = await resetTokenFor(user.email);

    const statuses = (await Promise.all([reset(token), reset(token), reset(token)])).map(
      (r) => r.status,
    );

    expect(statuses.filter((s) => s === 204)).toHaveLength(1);
    expect(statuses.filter((s) => s === 400)).toHaveLength(2);
    const reused = await reset(token, 'kata sandi ketiga kali');
    expect(await problemOf(reused)).toMatchObject({
      code: 'VALIDATION_ERROR',
      errors: { token: ['Token is invalid or expired'] },
    });
    await expect(verifyPassword(await storedHash(user.id), NEW_PASSWORD)).resolves.toBe(true);
  });

  it('rejects an expired token and changes nothing', async () => {
    const user = await createUser();
    const session = await t.login(user.email, OLD_PASSWORD);
    const token = await resetTokenFor(user.email);
    await t.prisma.authToken.update({
      where: { tokenHash: hashToken(token) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const response = await reset(token);

    expect(response.status).toBe(400);
    expect((await problemOf(response)).errors).toEqual({ token: ['Token is invalid or expired'] });
    expect(await storedHash(user.id)).toBe(oldPasswordHash);
    expect(await meStatus(session)).toBe(200);
  });

  it('does not accept an email-verification token', async () => {
    const user = await createUser({ verified: false });
    const token = 'verification-token-value-long-enough-0000000';
    await t.prisma.authToken.create({
      data: {
        userId: user.id,
        purpose: 'EMAIL_VERIFICATION',
        tokenHash: hashToken(token),
        email: user.email,
        expiresAt: new Date(Date.now() + HOUR),
      },
    });

    expect((await reset(token)).status).toBe(400);
    expect(await storedHash(user.id)).toBe(oldPasswordHash);
  });

  it('rejects a new password equal to the email without using up the token', async () => {
    const user = await createUser();
    const token = await resetTokenFor(user.email);

    const rejected = await reset(token, user.email.toUpperCase());

    expect(rejected.status).toBe(400);
    expect((await problemOf(rejected)).errors).toEqual({
      newPassword: ['Password must not be the same as the email'],
    });
    expect(await storedHash(user.id)).toBe(oldPasswordHash);
    expect((await reset(token)).status).toBe(204);
  });

  it('applies the length policy to the new password (IB-10)', async () => {
    const user = await createUser();
    const token = await resetTokenFor(user.email);
    const response = await reset(token, 'pendek12345');
    expect(response.status).toBe(400);
    expect(Object.keys((await problemOf(response)).errors ?? {})).toEqual(['newPassword']);
  });
});

describe('POST /auth/password/change', () => {
  it('replaces the password, keeps the current session, and revokes the others (IB-05)', async () => {
    const user = await createUser();
    const current = await t.login(user.email, OLD_PASSWORD);
    const other = await t.login(user.email, OLD_PASSWORD);

    const response = await change(current, OLD_PASSWORD, NEW_PASSWORD);

    expect(response.status).toBe(204);
    expect(await meStatus(current)).toBe(200);
    expect(await meStatus(other)).toBe(401);
    await expect(verifyPassword(await storedHash(user.id), NEW_PASSWORD)).resolves.toBe(true);
    await t.login(user.email, NEW_PASSWORD);
  });

  it('rejects a wrong current password and changes nothing', async () => {
    const user = await createUser();
    const current = await t.login(user.email, OLD_PASSWORD);
    const other = await t.login(user.email, OLD_PASSWORD);

    const response = await change(current, 'kata sandi yang salah', NEW_PASSWORD);

    expect(response.status).toBe(400);
    expect((await problemOf(response)).errors).toEqual({
      currentPassword: ['Current password is incorrect'],
    });
    expect(await storedHash(user.id)).toBe(oldPasswordHash);
    expect(await meStatus(current)).toBe(200);
    expect(await meStatus(other)).toBe(200);
  });

  it('rejects a new password equal to the email', async () => {
    const user = await createUser();
    const current = await t.login(user.email, OLD_PASSWORD);
    const response = await change(current, OLD_PASSWORD, user.email);
    expect(response.status).toBe(400);
    expect((await problemOf(response)).errors).toEqual({
      newPassword: ['Password must not be the same as the email'],
    });
    expect(await storedHash(user.id)).toBe(oldPasswordHash);
  });

  it('requires a session and a CSRF token', async () => {
    const user = await createUser();
    const current = await t.login(user.email, OLD_PASSWORD);

    expect((await change(undefined, OLD_PASSWORD, NEW_PASSWORD)).status).toBe(401);
    const withoutCsrf = await t.request('POST', '/auth/password/change', {
      session: current,
      headers: { 'x-csrf-token': '' },
      body: { currentPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD },
    });
    expect(withoutCsrf.status).toBe(403);
    expect(await storedHash(user.id)).toBe(oldPasswordHash);
  });
});
