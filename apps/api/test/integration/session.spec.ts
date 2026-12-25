import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/common/http/configure-app.js';
import { PrismaService } from '../../src/database/prisma.service.js';
import { hashToken } from '../../src/modules/authentication/auth-token.js';
import { hashPassword } from '../../src/modules/authentication/password.js';
import { testConfig } from '../support/test-config.js';
import { resetRateLimits } from './support/auth-client.js';

// Login, guard session, me, logout, dan pengelolaan session lewat HTTP nyata
// (api-endpoints.md, DEC-009, DEC-035, DEC-050, IB-02–04) dengan PostgreSQL finora_test.

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const PASSWORD = 'kata sandi yang panjang';

let app: NestExpressApplication;
let prisma: PrismaService;
let baseUrl: string;
let passwordHash: string;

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
  passwordHash = await hashPassword(PASSWORD);
});

afterAll(() => app.close());
beforeEach(() => resetRateLimits(app));

interface TestUser {
  id: string;
  email: string;
}

async function createUser(options: { verified?: boolean } = {}): Promise<TestUser> {
  const email = `sess-${randomUUID()}@example.test`;
  const user = await prisma.user.create({
    data: {
      email,
      displayName: 'Budi',
      passwordHash,
      emailVerifiedAt: options.verified === false ? null : new Date(),
    },
  });
  return { id: user.id, email };
}

// Token CSRF dari cookie `finora_csrf` saat login, per token session. Request di file ini
// berperilaku seperti frontend yang benar (Origin dan X-CSRF-Token); kasus serangan CSRF
// diuji di csrf.spec.ts.
const csrfTokens = new Map<string, string>();

function request(
  method: string,
  path: string,
  options: { cookie?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<Response> {
  const csrf = options.cookie ? csrfTokens.get(options.cookie) : undefined;
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      origin: 'http://localhost:3000',
      ...(options.body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(options.cookie ? { cookie: `finora_session=${options.cookie}` } : {}),
      ...(csrf ? { 'x-csrf-token': csrf } : {}),
      ...options.headers,
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

function login(
  email: string,
  password = PASSWORD,
  headers: Record<string, string> = {},
): Promise<Response> {
  return request('POST', '/auth/login', { body: { email, password }, headers });
}

function sessionCookie(response: Response): string | undefined {
  return response.headers.getSetCookie().find((c) => c.startsWith('finora_session='));
}

/** Login dan mengembalikan token session dari cookie. */
async function loginToken(email: string): Promise<string> {
  const response = await login(email);
  expect(response.status).toBe(200);
  const cookie = sessionCookie(response);
  const token = /^finora_session=([^;]+)/.exec(cookie ?? '')?.[1];
  if (!token) {
    throw new Error('No session cookie');
  }
  const csrfCookie = response.headers.getSetCookie().find((c) => c.startsWith('finora_csrf='));
  const csrf = /^finora_csrf=([^;]+)/.exec(csrfCookie ?? '')?.[1];
  if (csrf) {
    csrfTokens.set(token, csrf);
  }
  return token;
}

function sessionOf(token: string) {
  return prisma.session.findUniqueOrThrow({ where: { tokenHash: hashToken(token) } });
}

async function problem(response: Response): Promise<{ code: string; detail?: string }> {
  expect(response.headers.get('content-type')).toContain('application/problem+json');
  return (await response.json()) as { code: string; detail?: string };
}

describe('POST /auth/login', () => {
  it('creates a session, sets the session cookie, and returns the user object', async () => {
    const user = await createUser();
    const before = Date.now();

    const response = await login(user.email.toUpperCase(), PASSWORD, {
      'user-agent': 'TestAgent/1.0',
    });

    expect(response.status).toBe(200);
    const body = (await response.json()) as { data: Record<string, unknown> };
    expect(body).toEqual({
      data: {
        id: user.id,
        email: user.email,
        displayName: 'Budi',
        isEmailVerified: true,
        timezone: 'Asia/Jakarta',
        createdAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/) as unknown,
      },
    });

    const cookie = sessionCookie(response) ?? '';
    expect(cookie).toMatch(/^finora_session=[A-Za-z0-9_-]{43};/);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/');
    expect(cookie).not.toContain('Secure');
    expect(cookie).not.toContain('Domain');

    const token = /^finora_session=([^;]+)/.exec(cookie)?.[1] ?? '';
    const session = await sessionOf(token);
    expect(session.userId).toBe(user.id);
    expect(session.userAgent).toBe('TestAgent/1.0');
    expect(session.revokedAt).toBeNull();
    expect(session.idleExpiresAt.getTime() - before).toBeGreaterThan(7 * DAY - HOUR);
    expect(session.idleExpiresAt.getTime() - before).toBeLessThan(7 * DAY + HOUR);
    expect(session.absoluteExpiresAt.getTime() - before).toBeGreaterThan(30 * DAY - HOUR);
    expect(session.absoluteExpiresAt.getTime() - before).toBeLessThan(30 * DAY + HOUR);

    // Masa berlaku cookie = absolute_expires_at (IB-03).
    const expires = /Expires=([^;]+)/.exec(cookie)?.[1] ?? '';
    expect(
      Math.abs(new Date(expires).getTime() - session.absoluteExpiresAt.getTime()),
    ).toBeLessThan(1000);
  });

  it('creates a separate session for every login', async () => {
    const user = await createUser();
    const first = await loginToken(user.email);
    const second = await loginToken(user.email);
    expect(first).not.toBe(second);
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(2);
  });

  it('stores at most 512 characters of the user agent', async () => {
    const user = await createUser();
    const response = await login(user.email, PASSWORD, { 'user-agent': 'A'.repeat(2000) });
    const token = /^finora_session=([^;]+)/.exec(sessionCookie(response) ?? '')?.[1] ?? '';
    expect((await sessionOf(token)).userAgent).toHaveLength(512);
  });

  it('answers a wrong password and an unknown email identically, without a session', async () => {
    const user = await createUser();

    const wrongPassword = await login(user.email, 'kata sandi yang salah');
    const unknownEmail = await login(`nobody-${randomUUID()}@example.test`);

    for (const response of [wrongPassword, unknownEmail]) {
      expect(response.status).toBe(401);
      expect(sessionCookie(response)).toBeUndefined();
    }
    const [a, b] = [await problem(wrongPassword), await problem(unknownEmail)];
    expect(a).toEqual(b);
    expect(a.code).toBe('UNAUTHENTICATED');
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0);
  });

  it('reports EMAIL_NOT_VERIFIED only after the password is proven correct (DEC-035)', async () => {
    const user = await createUser({ verified: false });

    const wrong = await login(user.email, 'kata sandi yang salah');
    expect(wrong.status).toBe(401);
    expect((await problem(wrong)).code).toBe('UNAUTHENTICATED');

    const right = await login(user.email);
    expect(right.status).toBe(403);
    expect((await problem(right)).code).toBe('EMAIL_NOT_VERIFIED');
    expect(sessionCookie(right)).toBeUndefined();
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0);
  });

  it('validates the request', async () => {
    const response = await request('POST', '/auth/login', { body: { email: 'a@example.test' } });
    expect(response.status).toBe(400);
    expect(await problem(response)).toMatchObject({ code: 'VALIDATION_ERROR' });
  });
});

describe('session guard and GET /auth/me', () => {
  it('returns the same user object as login', async () => {
    const user = await createUser();
    const loginResponse = await login(user.email);
    const loginBody: unknown = await loginResponse.json();
    const token = /^finora_session=([^;]+)/.exec(sessionCookie(loginResponse) ?? '')?.[1] ?? '';

    const response = await request('GET', '/auth/me', { cookie: token });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(loginBody);
  });

  it.each([
    ['no cookie', undefined],
    ['an unknown token', 'A'.repeat(43)],
  ])('rejects a request with %s as UNAUTHENTICATED', async (_label, cookie) => {
    const response = await request('GET', '/auth/me', { cookie });
    expect(response.status).toBe(401);
    expect((await problem(response)).code).toBe('UNAUTHENTICATED');
  });

  it.each([
    ['revoked', { revokedAt: new Date() }],
    ['past its idle timeout', { idleExpiresAt: new Date(Date.now() - 1000) }],
    // CHECK `idle_expires_at <= absolute_expires_at`: mencapai absolute berarti idle juga habis.
    [
      'past its absolute timeout',
      {
        idleExpiresAt: new Date(Date.now() - 1000),
        absoluteExpiresAt: new Date(Date.now() - 1000),
      },
    ],
  ])('rejects a session that is %s', async (_label, change) => {
    const user = await createUser();
    const token = await loginToken(user.email);
    await prisma.session.update({ where: { tokenHash: hashToken(token) }, data: change });

    const response = await request('GET', '/auth/me', { cookie: token });

    expect(response.status).toBe(401);
    expect((await problem(response)).code).toBe('UNAUTHENTICATED');
  });

  it('extends the idle timeout on activity after 5 minutes (IB-04)', async () => {
    const user = await createUser();
    const token = await loginToken(user.email);
    const stale = new Date(Date.now() - 6 * 60_000);
    await prisma.session.update({
      where: { tokenHash: hashToken(token) },
      data: { lastActivityAt: stale, idleExpiresAt: new Date(Date.now() + HOUR) },
    });
    const before = Date.now();

    expect((await request('GET', '/auth/me', { cookie: token })).status).toBe(200);

    const session = await sessionOf(token);
    expect(session.lastActivityAt.getTime()).toBeGreaterThanOrEqual(before - 1000);
    expect(session.idleExpiresAt.getTime() - before).toBeGreaterThan(7 * DAY - HOUR);
  });

  it('does not write activity more than once per 5 minutes (IB-04)', async () => {
    const user = await createUser();
    const token = await loginToken(user.email);
    const recent = new Date(Date.now() - 60_000);
    const idle = new Date(Date.now() + HOUR);
    await prisma.session.update({
      where: { tokenHash: hashToken(token) },
      data: { lastActivityAt: recent, idleExpiresAt: idle },
    });

    expect((await request('GET', '/auth/me', { cookie: token })).status).toBe(200);

    const session = await sessionOf(token);
    expect(session.lastActivityAt).toEqual(recent);
    expect(session.idleExpiresAt).toEqual(idle);
  });

  it('never extends the idle timeout past the absolute timeout', async () => {
    const user = await createUser();
    const token = await loginToken(user.email);
    const absolute = new Date(Date.now() + DAY);
    await prisma.session.update({
      where: { tokenHash: hashToken(token) },
      data: {
        lastActivityAt: new Date(Date.now() - 6 * 60_000),
        idleExpiresAt: new Date(Date.now() + HOUR),
        absoluteExpiresAt: absolute,
      },
    });

    expect((await request('GET', '/auth/me', { cookie: token })).status).toBe(200);

    expect((await sessionOf(token)).idleExpiresAt).toEqual(absolute);
  });
});

describe('POST /auth/logout', () => {
  it('revokes only the current session and clears the cookie', async () => {
    const user = await createUser();
    const current = await loginToken(user.email);
    const otherDevice = await loginToken(user.email);

    const response = await request('POST', '/auth/logout', { cookie: current });

    expect(response.status).toBe(204);
    const cleared = sessionCookie(response) ?? '';
    expect(cleared).toMatch(/^finora_session=;/);
    expect(cleared).toContain('Expires=Thu, 01 Jan 1970');
    expect((await sessionOf(current)).revokedAt).toBeInstanceOf(Date);
    expect((await request('GET', '/auth/me', { cookie: current })).status).toBe(401);
    expect((await request('GET', '/auth/me', { cookie: otherDevice })).status).toBe(200);
  });

  it('is idempotent: no session or a revoked session still answers 204', async () => {
    const user = await createUser();
    const token = await loginToken(user.email);
    expect((await request('POST', '/auth/logout', { cookie: token })).status).toBe(204);
    expect((await request('POST', '/auth/logout', { cookie: token })).status).toBe(204);
    expect((await request('POST', '/auth/logout')).status).toBe(204);
  });
});

describe('GET /auth/sessions', () => {
  it('lists only the active sessions of the current user, newest first, without tokens', async () => {
    const user = await createUser();
    const oldest = await loginToken(user.email);
    const revoked = await loginToken(user.email);
    const expired = await loginToken(user.email);
    const current = await loginToken(user.email);
    await request('POST', '/auth/logout', { cookie: revoked });
    await prisma.session.update({
      where: { tokenHash: hashToken(expired) },
      data: { idleExpiresAt: new Date(Date.now() - 1000) },
    });
    const stranger = await createUser();
    await loginToken(stranger.email);

    const response = await request('GET', '/auth/sessions', { cookie: current });

    expect(response.status).toBe(200);
    const body = (await response.json()) as { data: Record<string, unknown>[] };
    expect(body.data.map((s) => s.id)).toEqual([
      (await sessionOf(current)).id,
      (await sessionOf(oldest)).id,
    ]);
    expect(body.data.map((s) => s.isCurrent)).toEqual([true, false]);
    expect(Object.keys(body.data[0] ?? {}).sort()).toEqual(
      ['createdAt', 'id', 'isCurrent', 'lastActivityAt', 'userAgent'].sort(),
    );
    expect(JSON.stringify(body)).not.toContain(current);
  });

  it('requires a session', async () => {
    expect((await request('GET', '/auth/sessions')).status).toBe(401);
  });
});

describe('DELETE /auth/sessions/{id}', () => {
  it('revokes another session of the same user', async () => {
    const user = await createUser();
    const current = await loginToken(user.email);
    const other = await loginToken(user.email);

    const response = await request('DELETE', `/auth/sessions/${(await sessionOf(other)).id}`, {
      cookie: current,
    });

    expect(response.status).toBe(204);
    expect(sessionCookie(response)).toBeUndefined();
    expect((await request('GET', '/auth/me', { cookie: other })).status).toBe(401);
    expect((await request('GET', '/auth/me', { cookie: current })).status).toBe(200);
  });

  it('revoking the current session also clears its cookie', async () => {
    const user = await createUser();
    const current = await loginToken(user.email);

    const response = await request('DELETE', `/auth/sessions/${(await sessionOf(current)).id}`, {
      cookie: current,
    });

    expect(response.status).toBe(204);
    expect(sessionCookie(response)).toMatch(/^finora_session=;/);
    expect((await request('GET', '/auth/me', { cookie: current })).status).toBe(401);
  });

  it("answers 404 for another user's session and leaves it active (ownership)", async () => {
    const user = await createUser();
    const current = await loginToken(user.email);
    const stranger = await createUser();
    const strangerToken = await loginToken(stranger.email);

    const response = await request(
      'DELETE',
      `/auth/sessions/${(await sessionOf(strangerToken)).id}`,
      { cookie: current },
    );

    expect(response.status).toBe(404);
    expect((await problem(response)).code).toBe('NOT_FOUND');
    expect((await sessionOf(strangerToken)).revokedAt).toBeNull();
    expect((await request('GET', '/auth/me', { cookie: strangerToken })).status).toBe(200);
  });

  it.each([
    ['an unknown id', () => Promise.resolve(randomUUID())],
    ['a non-UUID id', () => Promise.resolve('not-a-uuid')],
  ])('answers 404 for %s', async (_label, id) => {
    const user = await createUser();
    const current = await loginToken(user.email);
    const response = await request('DELETE', `/auth/sessions/${await id()}`, { cookie: current });
    expect(response.status).toBe(404);
    expect((await problem(response)).code).toBe('NOT_FOUND');
  });

  it('answers 404 for a session that is already revoked', async () => {
    const user = await createUser();
    const current = await loginToken(user.email);
    const other = await loginToken(user.email);
    const otherId = (await sessionOf(other)).id;
    expect((await request('DELETE', `/auth/sessions/${otherId}`, { cookie: current })).status).toBe(
      204,
    );
    expect((await request('DELETE', `/auth/sessions/${otherId}`, { cookie: current })).status).toBe(
      404,
    );
  });

  it('requires a session', async () => {
    expect((await request('DELETE', `/auth/sessions/${randomUUID()}`)).status).toBe(401);
  });
});
