import { describe, expect, it } from 'vitest';
import { InvalidConfigError, loadConfig } from './app-config.js';

const valid = {
  NODE_ENV: 'production',
  PORT: '4000',
  DATABASE_URL: 'postgresql://user:pass@db:5432/finora',
  WEB_ORIGIN: 'https://finora.example.com',
  CSRF_SECRET: 'x'.repeat(32),
  SMTP_HOST: 'smtp.example.com',
  SMTP_PORT: '587',
  SMTP_USER: 'mailer',
  SMTP_PASSWORD: 'smtp-secret',
  EMAIL_FROM: 'FINORA <no-reply@finora.example.com>',
};

function problemsOf(env: NodeJS.ProcessEnv): readonly string[] {
  try {
    loadConfig(env);
  } catch (error) {
    if (error instanceof InvalidConfigError) {
      return error.problems;
    }
    throw error;
  }
  throw new Error('Expected loadConfig to fail');
}

describe('loadConfig (DEC-047 IB-29, IB-30)', () => {
  it('membaca konfigurasi yang valid', () => {
    expect(loadConfig(valid)).toEqual({
      nodeEnv: 'production',
      port: 4000,
      databaseUrl: valid.DATABASE_URL,
      webOrigin: valid.WEB_ORIGIN,
      csrfSecret: valid.CSRF_SECRET,
      trustProxy: false,
      smtp: {
        host: 'smtp.example.com',
        port: 587,
        secure: false,
        auth: { user: 'mailer', password: 'smtp-secret' },
      },
      emailFrom: 'FINORA <no-reply@finora.example.com>',
    });
  });

  it('memakai PORT 4000 bila tidak diisi', () => {
    expect(loadConfig({ ...valid, PORT: undefined }).port).toBe(4000);
  });

  it('melaporkan semua variabel wajib yang hilang sekaligus, termasuk NODE_ENV', () => {
    expect(problemsOf({})).toEqual([
      'NODE_ENV is required',
      'DATABASE_URL is required',
      'WEB_ORIGIN is required',
      'CSRF_SECRET is required',
      'SMTP_HOST is required',
      'SMTP_PORT is required',
      'EMAIL_FROM is required',
    ]);
  });

  it('menganggap nilai kosong sama dengan tidak diisi', () => {
    expect(problemsOf({ ...valid, CSRF_SECRET: '  ' })).toEqual(['CSRF_SECRET is required']);
  });

  it.each([
    [{ NODE_ENV: 'staging' }, 'NODE_ENV must be one of development, test, production'],
    [{ PORT: '70000' }, 'PORT must be an integer between 1 and 65535'],
    [{ PORT: '40a' }, 'PORT must be an integer between 1 and 65535'],
    [{ DATABASE_URL: 'mysql://db/finora' }, 'DATABASE_URL must be a postgresql:// URL'],
    [
      { WEB_ORIGIN: 'https://finora.example.com/app' },
      'WEB_ORIGIN must be an origin such as https://app.example.com (no path)',
    ],
    [{ CSRF_SECRET: 'short' }, 'CSRF_SECRET must be at least 32 characters'],
    [{ SMTP_PORT: '0' }, 'SMTP_PORT must be an integer between 1 and 65535'],
    [{ SMTP_SECURE: 'yes' }, 'SMTP_SECURE must be true or false'],
    [{ SMTP_PASSWORD: undefined }, 'SMTP_USER and SMTP_PASSWORD must be set together'],
    [{ EMAIL_FROM: 'bukan-alamat' }, 'EMAIL_FROM must be an address or "Name <address>"'],
  ])('menolak nilai tidak valid %j', (override, message) => {
    expect(problemsOf({ ...valid, ...override })).toEqual([message]);
  });

  it('menerima TRUST_PROXY berupa jumlah hop atau daftar alamat proxy (IB-15)', () => {
    expect(loadConfig({ ...valid, TRUST_PROXY: '1' }).trustProxy).toBe(1);
    expect(loadConfig({ ...valid, TRUST_PROXY: 'loopback, 10.0.0.0/8' }).trustProxy).toEqual([
      'loopback',
      '10.0.0.0/8',
    ]);
  });

  it('menolak TRUST_PROXY yang mempercayai semua proxy', () => {
    for (const value of ['true', '*', '0']) {
      expect(problemsOf({ ...valid, TRUST_PROXY: value })).toHaveLength(1);
    }
  });

  it('mengizinkan SMTP tanpa autentikasi dan TLS langsung (DEC-034)', () => {
    const config = loadConfig({
      ...valid,
      SMTP_USER: undefined,
      SMTP_PASSWORD: undefined,
      SMTP_SECURE: 'true',
      EMAIL_FROM: 'no-reply@finora.example.com',
    });
    expect(config.smtp).toEqual({ host: 'smtp.example.com', port: 587, secure: true });
    expect(config.emailFrom).toBe('no-reply@finora.example.com');
  });
});
