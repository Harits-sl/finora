import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthenticationRepository } from '../../src/modules/authentication/authentication.repository.js';
import { hashPassword, verifyPassword } from '../../src/modules/authentication/password.js';
import { testConfig } from '../support/test-config.js';
import {
  problemOf,
  resetRateLimits,
  startTestApp,
  type TestApp,
  type TestSession,
} from './support/auth-client.js';
import { countEmails, waitForEmail } from './support/mailpit.js';

// Temuan security review modul Authentication (DEC-055) lewat HTTP nyata.

const PASSWORD = 'kata sandi yang lama';
const NEW_PASSWORD = 'kata sandi yang baru';
const RESET_PASSWORD = 'kata sandi hasil reset';

let t: TestApp;
let repository: AuthenticationRepository;
let passwordHash: string;
let resetHash: string;

beforeAll(async () => {
  t = await startTestApp(testConfig());
  repository = t.app.get(AuthenticationRepository);
  passwordHash = await hashPassword(PASSWORD);
  resetHash = await hashPassword(RESET_PASSWORD);
});
afterAll(() => t.close());
beforeEach(() => resetRateLimits(t.app));
afterEach(() => vi.restoreAllMocks());

async function createUser(): Promise<{ id: string; email: string }> {
  const email = `hard-${randomUUID()}@example.test`;
  const user = await t.prisma.user.create({
    data: { email, displayName: 'Budi', passwordHash, emailVerifiedAt: new Date() },
  });
  return { id: user.id, email };
}

const login = (email: string, password: string) =>
  t.request('POST', '/auth/login', { body: { email, password } });
const me = async (session: TestSession) => (await t.request('GET', '/auth/me', { session })).status;
const activeSessions = (userId: string) =>
  t.prisma.session.count({ where: { userId, revokedAt: null } });
const storedHash = async (userId: string) =>
  (await t.prisma.user.findUniqueOrThrow({ where: { id: userId } })).passwordHash;
const change = (session: TestSession) =>
  t.request('POST', '/auth/password/change', {
    session,
    body: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
  });

async function resetToken(email: string): Promise<string> {
  await t.request('POST', '/auth/password/forgot', { body: { email } });
  const match = /#token=([A-Za-z0-9_-]+)/.exec((await waitForEmail(email)).Text);
  return match?.[1] ?? '';
}

const reset = (token: string) =>
  t.request('POST', '/auth/password/reset', { body: { token, newPassword: RESET_PASSWORD } });

describe('registration followed by login does not reveal registered emails', () => {
  it('answers the same for an email that was new and one that already existed', async () => {
    const existing = (await createUser()).email;
    const fresh = `hard-${randomUUID()}@example.test`;
    const answers = [];
    for (const email of [existing, fresh]) {
      await t.request('POST', '/auth/register', {
        body: { email, password: NEW_PASSWORD, displayName: 'Penguji' },
      });
      const response = await login(email, NEW_PASSWORD);
      answers.push({ status: response.status, body: await response.json() });
    }
    expect(answers[0]).toEqual(answers[1]);
    expect(answers[0]?.status).toBe(401);
  });
});

describe('a password change while a request is in flight', () => {
  it('leaves no session for a login that verified the old password', async () => {
    const user = await createUser();
    const find = repository.findUserCredentialsByEmail.bind(repository);
    vi.spyOn(repository, 'findUserCredentialsByEmail').mockImplementationOnce(async (email) => {
      const record = await find(email);
      await repository.setPasswordFromReset(user.id, passwordHash, resetHash, new Date());
      return record;
    });

    expect((await login(user.email, PASSWORD)).status).toBe(401);
    expect(await activeSessions(user.id)).toBe(0);
  });

  it('does not let a change-password request overwrite a reset', async () => {
    const user = await createUser();
    const session = await t.login(user.email, PASSWORD);
    const find = repository.findUserCredentialsById.bind(repository);
    vi.spyOn(repository, 'findUserCredentialsById').mockImplementationOnce(async (id) => {
      const record = await find(id);
      await repository.setPasswordFromReset(user.id, passwordHash, resetHash, new Date());
      return record;
    });

    expect((await change(session)).status).toBe(401);
    expect(await storedHash(user.id)).toBe(resetHash);
  });

  it('rejects a change-password whose verified password is no longer current', async () => {
    const user = await createUser();
    const session = await t.login(user.email, PASSWORD);
    const find = repository.findUserCredentialsById.bind(repository);
    vi.spyOn(repository, 'findUserCredentialsById').mockImplementationOnce(async (id) => {
      const record = await find(id);
      await t.prisma.user.update({ where: { id }, data: { passwordHash: resetHash } });
      return record;
    });

    const response = await change(session);

    expect(response.status).toBe(400);
    expect(Object.keys((await problemOf(response)).errors ?? {})).toEqual(['currentPassword']);
    expect(await storedHash(user.id)).toBe(resetHash);
  });

  it('makes the login re-check wait for an uncommitted password change', async () => {
    const user = await createUser();
    let commit = () => {};
    const held = new Promise<void>((resolve) => (commit = resolve));
    let updated = () => {};
    const started = new Promise<void>((resolve) => (updated = resolve));
    const writer = t.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { passwordHash: resetHash } });
      updated();
      await held;
    });
    await started;

    let settled = false;
    const read = repository.readPasswordHashForShare(user.id).finally(() => (settled = true));
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(settled).toBe(false);
    commit();
    await writer;

    expect(await read).toBe(resetHash);
  });
});

describe('password reset links', () => {
  it('stop working once the password is changed', async () => {
    const user = await createUser();
    const session = await t.login(user.email, PASSWORD);
    const token = await resetToken(user.email);

    expect((await change(session)).status).toBe(204);

    expect((await reset(token)).status).toBe(400);
    await expect(verifyPassword(await storedHash(user.id), NEW_PASSWORD)).resolves.toBe(true);
  });

  it('does not overwrite a password that changed while the reset was running', async () => {
    const user = await createUser();
    const token = await resetToken(user.email);
    const otherHash = await hashPassword(NEW_PASSWORD);
    const store = repository.setPasswordFromReset.bind(repository);
    vi.spyOn(repository, 'setPasswordFromReset').mockImplementationOnce(async (...args) => {
      await store(user.id, passwordHash, otherHash, new Date());
      return store(...args);
    });

    const response = await reset(token);

    expect(response.status).toBe(400);
    expect((await problemOf(response)).errors).toHaveProperty('token');
    expect(await storedHash(user.id)).toBe(otherHash);
  });

  it('reach an account registered with a decomposed (NFD) address', async () => {
    const email = `jose\u0301-${randomUUID()}@example.test`;
    await t.request('POST', '/auth/register', {
      body: { email, password: PASSWORD, displayName: 'Jose' },
    });
    const stored = email.normalize('NFC');
    await waitForEmail(stored);

    await t.request('POST', '/auth/password/forgot', { body: { email } });

    await expect.poll(() => countEmails(stored)).toBe(2);
  });

  it('can be retried when storing the new password fails', async () => {
    const user = await createUser();
    const session = await t.login(user.email, PASSWORD);
    const token = await resetToken(user.email);
    vi.spyOn(repository, 'setPasswordFromReset').mockRejectedValueOnce(new Error('database down'));

    expect((await reset(token)).status).toBe(500);
    // Library mencabut session sebelum menyimpan password; password lama tetap berlaku.
    expect(await me(session)).toBe(401);
    expect(await storedHash(user.id)).toBe(passwordHash);

    expect((await reset(token)).status).toBe(204);
    await expect(verifyPassword(await storedHash(user.id), RESET_PASSWORD)).resolves.toBe(true);
  });
});

describe('login and rate limit', () => {
  it('revokes the previous session of the same browser (session fixation)', async () => {
    const user = await createUser();
    const first = await t.login(user.email, PASSWORD);

    const second = await t.request('POST', '/auth/login', {
      body: { email: user.email, password: PASSWORD },
      headers: { cookie: `finora_session=${first.token}` },
    });

    expect(second.status).toBe(200);
    expect(await me(first)).toBe(401);
    expect(await activeSessions(user.id)).toBe(1);
  });

  it('does not count requests from another origin against the quota', async () => {
    const user = await createUser();
    for (let attempt = 0; attempt < 8; attempt++) {
      const response = await t.request('POST', '/auth/login', {
        body: { email: user.email, password: 'salah' },
        headers: { origin: 'https://evil.example' },
      });
      expect(response.status).toBe(403);
    }
    expect((await login(user.email, PASSWORD)).status).toBe(200);
  });
});
