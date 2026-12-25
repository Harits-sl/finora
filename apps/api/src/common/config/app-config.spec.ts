import { describe, expect, it } from 'vitest';
import { InvalidConfigError, loadConfig } from './app-config.js';

const valid = {
  NODE_ENV: 'production',
  PORT: '4000',
  DATABASE_URL: 'postgresql://user:pass@db:5432/finora',
  WEB_ORIGIN: 'https://finora.example.com',
  CSRF_SECRET: 'x'.repeat(32),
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
});
