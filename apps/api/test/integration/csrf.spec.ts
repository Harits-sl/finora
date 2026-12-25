import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { csrfTokenFor } from '../../src/common/csrf/csrf-token.js';
import { configureApp } from '../../src/common/http/configure-app.js';
import { PrismaService } from '../../src/database/prisma.service.js';
import { hashToken } from '../../src/modules/authentication/auth-token.js';
import { hashPassword } from '../../src/modules/authentication/password.js';
import { testConfig } from '../support/test-config.js';
import { resetRateLimits } from './support/auth-client.js';

// Perlindungan CSRF (IB-07–09, api-overview.md): pemeriksaan Origin untuk semua request yang
// mengubah state, dan signed double-submit token untuk request dengan session.

const config = testConfig();
const ORIGIN = config.webOrigin;
const PASSWORD = 'kata sandi yang panjang';

let app: NestExpressApplication;
let prisma: PrismaService;
let baseUrl: string;
let passwordHash: string;

beforeAll(async () => {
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

async function createUser(): Promise<string> {
  const email = `csrf-${randomUUID()}@example.test`;
  await prisma.user.create({
    data: { email, displayName: 'Budi', passwordHash, emailVerifiedAt: new Date() },
  });
  return email;
}

function send(
  method: string,
  path: string,
  headers: Record<string, string>,
  body?: unknown,
): Promise<Response> {
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function cookieValue(response: Response, name: string): string | undefined {
  const cookie = response.headers.getSetCookie().find((c) => c.startsWith(`${name}=`));
  return cookie ? /^[^=]+=([^;]*)/.exec(cookie)?.[1] : undefined;
}

interface LoggedIn {
  session: string;
  csrf: string;
  sessionId: string;
}

async function loggedIn(email: string): Promise<LoggedIn> {
  const response = await send(
    'POST',
    '/auth/login',
    { origin: ORIGIN },
    { email, password: PASSWORD },
  );
  expect(response.status).toBe(200);
  const session = cookieValue(response, 'finora_session') ?? '';
  const csrf = cookieValue(response, 'finora_csrf') ?? '';
  const { id } = await prisma.session.findUniqueOrThrow({
    where: { tokenHash: hashToken(session) },
  });
  return { session, csrf, sessionId: id };
}

async function expectCsrfInvalid(response: Response): Promise<void> {
  expect(response.status).toBe(403);
  expect(response.headers.get('content-type')).toContain('application/problem+json');
  expect(((await response.json()) as { code: string }).code).toBe('CSRF_INVALID');
}

function isActive(sessionId: string): Promise<boolean> {
  return prisma.session
    .findUniqueOrThrow({ where: { id: sessionId } })
    .then((s) => s.revokedAt === null);
}

describe('CSRF cookie (IB-07, IB-09)', () => {
  it('is set at login as a readable HMAC of the session id, expiring with the session', async () => {
    const email = await createUser();
    const response = await send(
      'POST',
      '/auth/login',
      { origin: ORIGIN },
      { email, password: PASSWORD },
    );

    const raw = response.headers.getSetCookie().find((c) => c.startsWith('finora_csrf=')) ?? '';
    expect(raw).not.toContain('HttpOnly');
    expect(raw).toContain('SameSite=Lax');
    expect(raw).toContain('Path=/');

    const session = cookieValue(response, 'finora_session') ?? '';
    const stored = await prisma.session.findUniqueOrThrow({
      where: { tokenHash: hashToken(session) },
    });
    expect(cookieValue(response, 'finora_csrf')).toBe(csrfTokenFor(stored.id, config.csrfSecret));
    const expires = /Expires=([^;]+)/.exec(raw)?.[1] ?? '';
    expect(Math.abs(new Date(expires).getTime() - stored.absoluteExpiresAt.getTime())).toBeLessThan(
      1000,
    );
  });

  it('is cleared on logout', async () => {
    const user = await loggedIn(await createUser());
    const response = await send('POST', '/auth/logout', {
      origin: ORIGIN,
      cookie: `finora_session=${user.session}`,
    });
    expect(response.status).toBe(204);
    expect(cookieValue(response, 'finora_csrf')).toBe('');
  });
});

describe('Origin check on public endpoints (IB-08)', () => {
  it.each([
    ['missing', {}],
    ['from another site', { origin: 'https://evil.example' }],
    ['"null" (sandboxed or file origin)', { origin: 'null' }],
    ['with a trailing slash', { origin: `${ORIGIN}/` }],
    ['on another port', { origin: 'http://localhost:3001' }],
  ])('rejects login when Origin is %s, without creating a session', async (_label, headers) => {
    const email = await createUser();

    const response = await send('POST', '/auth/login', headers, { email, password: PASSWORD });

    await expectCsrfInvalid(response);
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(await prisma.session.count({ where: { user: { email } } })).toBe(0);
  });

  it('rejects register from another origin and creates nothing', async () => {
    const email = `csrf-${randomUUID()}@example.test`;
    const response = await send(
      'POST',
      '/auth/register',
      { origin: 'https://evil.example' },
      { email, password: PASSWORD, displayName: 'Budi' },
    );
    await expectCsrfInvalid(response);
    expect(await prisma.user.count({ where: { email } })).toBe(0);
  });

  it('rejects logout from another origin and keeps the session', async () => {
    const user = await loggedIn(await createUser());
    const response = await send('POST', '/auth/logout', {
      origin: 'https://evil.example',
      cookie: `finora_session=${user.session}`,
    });
    await expectCsrfInvalid(response);
    expect(await isActive(user.sessionId)).toBe(true);
  });

  it('does not require Origin for safe methods', async () => {
    const user = await loggedIn(await createUser());
    const response = await send('GET', '/auth/me', { cookie: `finora_session=${user.session}` });
    expect(response.status).toBe(200);
  });
});

describe('CSRF token on authenticated state-changing requests (IB-07)', () => {
  async function revokeOther(headers: (user: LoggedIn) => Record<string, string>) {
    const email = await createUser();
    const user = await loggedIn(email);
    const target = await loggedIn(email);
    const response = await send('DELETE', `/auth/sessions/${target.sessionId}`, {
      cookie: `finora_session=${user.session}`,
      ...headers(user),
    });
    return { response, target };
  }

  it('accepts the token of the current session with the right Origin', async () => {
    const { response, target } = await revokeOther((user) => ({
      origin: ORIGIN,
      'x-csrf-token': user.csrf,
    }));
    expect(response.status).toBe(204);
    expect(await isActive(target.sessionId)).toBe(false);
  });

  it.each([
    ['the header is missing', () => ({ origin: ORIGIN })],
    [
      'only the cookie is sent',
      (u: LoggedIn) => ({
        origin: ORIGIN,
        cookie: `finora_session=${u.session}; finora_csrf=${u.csrf}`,
      }),
    ],
    ['the token is wrong', () => ({ origin: ORIGIN, 'x-csrf-token': 'A'.repeat(43) })],
    [
      'the Origin is wrong',
      (u: LoggedIn) => ({ origin: 'https://evil.example', 'x-csrf-token': u.csrf }),
    ],
  ])('rejects the request when %s, changing nothing', async (_label, headers) => {
    const { response, target } = await revokeOther(headers);
    await expectCsrfInvalid(response);
    expect(await isActive(target.sessionId)).toBe(true);
  });

  it("rejects the token of another session, even the same user's", async () => {
    const email = await createUser();
    const user = await loggedIn(email);
    const target = await loggedIn(email);

    const response = await send('DELETE', `/auth/sessions/${target.sessionId}`, {
      origin: ORIGIN,
      cookie: `finora_session=${user.session}`,
      'x-csrf-token': target.csrf,
    });

    await expectCsrfInvalid(response);
    expect(await isActive(target.sessionId)).toBe(true);
  });

  it('answers 401 before checking CSRF when there is no session', async () => {
    const response = await send('DELETE', `/auth/sessions/${randomUUID()}`, {
      origin: ORIGIN,
      'x-csrf-token': 'A'.repeat(43),
    });
    expect(response.status).toBe(401);
  });
});
