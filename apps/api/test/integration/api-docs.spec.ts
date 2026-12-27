import { readFileSync } from 'node:fs';
import { ERROR_DEFINITIONS } from '@finora/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { testConfig } from '../support/test-config.js';
import { startTestApp, type TestApp } from './support/auth-client.js';

// Dokumen API harus selaras dengan implementasi (CLAUDE.md §15, DEC-018): tabel di docs/05-api
// dibandingkan dengan OpenAPI dan katalog error code.

/** Endpoint yang sudah dirancang tetapi baru dibangun di Phase 4. */
const PLANNED = ['/dashboard/', '/reports/', '/settings'];

function tableRows(file: string): string[][] {
  return readFileSync(new URL(`../../../../docs/05-api/${file}`, import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.startsWith('|'))
    .map((line) =>
      line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim().replaceAll('`', '')),
    );
}

let t: TestApp;
let paths: Record<string, Record<string, { security?: unknown }>>;

beforeAll(async () => {
  t = await startTestApp(testConfig());
  const response = await t.request('GET', '/docs/openapi.json');
  ({ paths } = (await response.json()) as { paths: typeof paths });
});

afterAll(() => t.close());

describe('docs/05-api matches the implementation', () => {
  it('lists exactly the implemented endpoints, with the same authentication', () => {
    const documented = tableRows('api-endpoints.md')
      .filter(([method, path]) => /^[A-Z]+$/.test(method ?? '') && path?.startsWith('/api/v1/'))
      .filter(([, path]) => !PLANNED.some((prefix) => path?.startsWith(`/api/v1${prefix}`)))
      .map(([method, path, , auth]) => `${method} ${path} ${auth}`);
    const implemented = Object.entries(paths).flatMap(([path, operations]) =>
      Object.entries(operations).map(
        ([method, operation]) =>
          `${method.toUpperCase()} ${path} ${operation.security ? 'Wajib' : 'Publik'}`,
      ),
    );

    expect(documented.sort()).toEqual(implemented.sort());
  });

  it('lists every error code with its HTTP status', () => {
    const documented = tableRows('api-overview.md')
      .filter(([status, code]) => /^\d{3}$/.test(status ?? '') && /^[A-Z_]+$/.test(code ?? ''))
      .map(([status, code]) => `${status} ${code}`);
    const implemented = Object.entries(ERROR_DEFINITIONS).map(
      ([code, { status }]) => `${status} ${code}`,
    );

    expect(documented.sort()).toEqual(implemented.sort());
  });
});
