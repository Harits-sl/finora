import type { AppConfig } from '../../src/common/config/app-config.js';

// Infrastruktur test lokal mengikuti docker-compose.yml; CI dan mesin lain dapat menimpanya.
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL || 'postgresql://finora:finora@localhost:5432/finora_test';
export const TEST_SMTP_HOST = process.env.TEST_SMTP_HOST || 'localhost';
export const TEST_SMTP_PORT = Number(process.env.TEST_SMTP_PORT || 1025);
/** API HTTP Mailpit untuk membaca email yang tertangkap. */
export const TEST_MAILPIT_URL = process.env.TEST_MAILPIT_URL || 'http://localhost:8025';

/** Konfigurasi aplikasi untuk test; nilai yang tidak dipakai test tertentu tetap valid. */
export function testConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    nodeEnv: 'test',
    port: 0,
    databaseUrl: TEST_DATABASE_URL,
    webOrigin: 'http://localhost:3000',
    csrfSecret: 'x'.repeat(32),
    trustProxy: false,
    smtp: { host: TEST_SMTP_HOST, port: TEST_SMTP_PORT, secure: false },
    emailFrom: 'FINORA <no-reply@finora.test>',
    ...overrides,
  };
}
