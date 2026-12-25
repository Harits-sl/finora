import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ThrottlerStorageService } from '@nestjs/throttler';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../../src/app.module.js';
import type { AppConfig } from '../../../src/common/config/app-config.js';
import { configureApp } from '../../../src/common/http/configure-app.js';
import { PrismaService } from '../../../src/database/prisma.service.js';

/** Session hasil login: token cookie session dan token CSRF dari cookie `finora_csrf`. */
export interface TestSession {
  readonly token: string;
  readonly csrf: string;
}

export interface TestApp {
  readonly app: NestExpressApplication;
  readonly prisma: PrismaService;
  /**
   * Request seperti frontend yang benar: `Origin` = `WEB_ORIGIN`, dan untuk session juga cookie
   * serta `X-CSRF-Token`. Header di `headers` menimpa nilai bawaan.
   */
  request(
    method: string,
    path: string,
    options?: { session?: TestSession; body?: unknown; headers?: Record<string, string> },
  ): Promise<Response>;
  /** Login yang harus berhasil. */
  login(email: string, password: string): Promise<TestSession>;
  close(): Promise<void>;
}

/** Aplikasi lengkap (AppModule + configureApp) di port acak, dengan PostgreSQL dan SMTP test. */
export async function startTestApp(config: AppConfig): Promise<TestApp> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule.register(config)],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app, config);
  await app.listen(0, '127.0.0.1');
  const baseUrl = `${await app.getUrl()}/api/v1`;

  const request: TestApp['request'] = (method, path, options = {}) =>
    fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        origin: config.webOrigin,
        ...(options.body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(options.session
          ? {
              cookie: `finora_session=${options.session.token}`,
              'x-csrf-token': options.session.csrf,
            }
          : {}),
        ...options.headers,
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });

  const login: TestApp['login'] = async (email, password) => {
    const response = await request('POST', '/auth/login', { body: { email, password } });
    if (response.status !== 200) {
      throw new Error(`Login failed with ${response.status}`);
    }
    const token = cookieValue(response, 'finora_session');
    const csrf = cookieValue(response, 'finora_csrf');
    if (!token || !csrf) {
      throw new Error('Login did not set session and CSRF cookies');
    }
    return { token, csrf };
  };

  return { app, prisma: app.get(PrismaService), request, login, close: () => app.close() };
}

export function cookieValue(response: Response, name: string): string | undefined {
  const cookie = response.headers.getSetCookie().find((c) => c.startsWith(`${name}=`));
  return cookie ? /^[^=]+=([^;]*)/.exec(cookie)?.[1] : undefined;
}

export async function problemOf(
  response: Response,
): Promise<{ code: string; errors?: Record<string, string[]> }> {
  if (!response.headers.get('content-type')?.includes('application/problem+json')) {
    throw new Error(`Expected problem+json, got ${response.headers.get('content-type')}`);
  }
  return (await response.json()) as { code: string; errors?: Record<string, string[]> };
}

/**
 * Menghapus seluruh hitungan rate limit, agar setiap test mulai dari nol: semua request test
 * datang dari satu IP dan akan saling menghabiskan batas per IP (IB-14).
 */
export function resetRateLimits(app: INestApplication): void {
  // Satu-satunya API publik storage yang mengosongkan semua hitungan; pembersihan berkala
  // dimulai lagi otomatis pada request berikutnya.
  app.get(ThrottlerStorageService).onApplicationShutdown();
}
