import { defineConfig, devices } from '@playwright/test';

// E2E (DEC-036, DEC-052 tahap 2.12): API dan web dijalankan khusus untuk E2E di port terpisah,
// memakai database finora_test, sehingga tidak bentrok dengan server development (3000/4000)
// dan hitungan rate limit in-memory selalu mulai dari nol. Membutuhkan Docker Compose
// (PostgreSQL dan Mailpit) yang sedang berjalan. Jangan jalankan bersamaan dengan integration
// test API, karena keduanya memakai finora_test.
const WEB_PORT = 3100;
const API_PORT = 4100;
const WEB_ORIGIN = `http://localhost:${WEB_PORT}`;
const API_URL = `http://localhost:${API_PORT}`;
const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL || 'postgresql://finora:finora@localhost:5432/finora_test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: WEB_ORIGIN,
    locale: 'id-ID',
    timezoneId: 'Asia/Jakarta',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // Variabel di sini mengalahkan nilai .env (Node --env-file tidak menimpa env yang sudah ada).
      command:
        'pnpm build && pnpm db:deploy && node --env-file-if-exists=../../.env dist/database/seed.js && node --env-file-if-exists=../../.env dist/main.js',
      cwd: '../api',
      // 401 dianggap siap oleh Playwright.
      url: `${API_URL}/api/v1/auth/me`,
      env: {
        DATABASE_URL: TEST_DATABASE_URL,
        PORT: String(API_PORT),
        WEB_ORIGIN,
        NODE_ENV: 'development',
      },
      reuseExistingServer: false,
      timeout: 180_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      // Build produksi: E2E menguji hasil build yang sama dengan yang dideploy.
      command: `pnpm build && pnpm start -p ${WEB_PORT}`,
      url: `${WEB_ORIGIN}/login`,
      env: { API_INTERNAL_URL: API_URL },
      reuseExistingServer: false,
      timeout: 240_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
  ],
});
