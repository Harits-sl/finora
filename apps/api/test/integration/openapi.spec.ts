import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { testConfig } from '../support/test-config.js';
import { startTestApp, type TestApp } from './support/auth-client.js';

// Dokumen OpenAPI adalah API contract resmi (DEC-018, DEC-048): endpoint Authentication harus
// tercantum lengkap dengan skema keamanan dan respons error Problem Details.

interface Operation {
  security?: Record<string, string[]>[];
  responses: Record<string, { description: string; content?: Record<string, unknown> }>;
}
interface OpenApiDocument {
  paths: Record<string, Record<string, Operation>>;
  components: { securitySchemes: Record<string, { type: string; in: string; name: string }> };
}

let t: TestApp;
let document: OpenApiDocument;

beforeAll(async () => {
  t = await startTestApp(testConfig());
  const response = await t.request('GET', '/docs/openapi.json');
  expect(response.status).toBe(200);
  document = (await response.json()) as OpenApiDocument;
});

afterAll(() => t.close());

function operation(method: string, path: string): Operation {
  const found = document.paths[`/api/v1${path}`]?.[method];
  if (!found) {
    throw new Error(`${method.toUpperCase()} ${path} is not documented`);
  }
  return found;
}

const PUBLIC = [
  ['post', '/auth/register'],
  ['post', '/auth/email-verification/confirm'],
  ['post', '/auth/email-verification/resend'],
  ['post', '/auth/login'],
  ['post', '/auth/logout'],
  ['post', '/auth/password/forgot'],
  ['post', '/auth/password/reset'],
] as const;

describe('OpenAPI: Authentication', () => {
  it('declares the session cookie and CSRF header security schemes', () => {
    expect(document.components.securitySchemes.session).toMatchObject({
      type: 'apiKey',
      in: 'cookie',
      name: 'finora_session',
    });
    expect(document.components.securitySchemes.csrf).toMatchObject({
      type: 'apiKey',
      in: 'header',
      name: 'X-CSRF-Token',
    });
  });

  it.each(PUBLIC)('documents %s %s without security', (method, path) => {
    expect(operation(method, path).security).toBeUndefined();
  });

  it.each([
    ['get', '/auth/me', [{ session: [] }]],
    ['get', '/auth/sessions', [{ session: [] }]],
    ['post', '/auth/password/change', [{ session: [], csrf: [] }]],
    ['delete', '/auth/sessions/{id}', [{ session: [], csrf: [] }]],
    ['post', '/transactions/{id}/reversal', [{ session: [], csrf: [] }]],
    ['post', '/transfers/{id}/reversal', [{ session: [], csrf: [] }]],
  ])(
    'requires the session (and CSRF in the same requirement for writes) on %s %s',
    (method, path, security) => {
      // Setiap objek di `security` adalah alternatif; session dan CSRF wajib berada di satu objek.
      expect(operation(method, path).security).toEqual(security);
    },
  );

  it('documents errors as application/problem+json grouped by status', () => {
    const login = operation('post', '/auth/login');

    expect(Object.keys(login.responses).sort()).toEqual(['200', '400', '401', '403', '429']);
    expect(login.responses['403']?.description).toBe('CSRF_INVALID');
    expect(login.responses['429']?.content).toEqual({
      'application/problem+json': { schema: { $ref: '#/components/schemas/ProblemDetailsSchema' } },
    });
  });

  it('documents 429 on every rate-limited endpoint', () => {
    const limited = [
      ['post', '/auth/register'],
      ['post', '/auth/email-verification/resend'],
      ['post', '/auth/login'],
      ['post', '/auth/password/forgot'],
      ['post', '/auth/password/change'],
      ['get', '/auth/me'],
      ['get', '/auth/sessions'],
      ['delete', '/auth/sessions/{id}'],
    ] as const;
    for (const [method, path] of limited) {
      expect(operation(method, path).responses, `${method} ${path}`).toHaveProperty('429');
    }
  });
});

describe('OpenAPI: Accounts', () => {
  it.each([
    ['get', '/accounts', [{ session: [] }]],
    ['get', '/accounts/{id}', [{ session: [] }]],
    ['get', '/accounts/{id}/ledger-entries', [{ session: [] }]],
    ['get', '/accounts/{id}/balance', [{ session: [] }]],
    ['post', '/accounts', [{ session: [], csrf: [] }]],
    ['patch', '/accounts/{id}', [{ session: [], csrf: [] }]],
    ['delete', '/accounts/{id}', [{ session: [], csrf: [] }]],
  ])(
    'requires the session (and CSRF in the same requirement for writes) on %s %s',
    (method, path, security) => {
      expect(operation(method, path).security).toEqual(security);
      expect(operation(method, path).responses, `${method} ${path}`).toHaveProperty('429');
    },
  );

  it('documents the Idempotency-Key header and the business errors of the write endpoints', () => {
    const create = operation('post', '/accounts') as Operation & {
      parameters?: { name: string; in: string; required?: boolean }[];
    };

    expect(create.parameters).toContainEqual(
      expect.objectContaining({ name: 'Idempotency-Key', in: 'header', required: true }),
    );
    expect(create.responses['409']?.description).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(operation('delete', '/accounts/{id}').responses['422']?.description).toBe(
      'ACCOUNT_BALANCE_NOT_ZERO',
    );
  });
});

describe('OpenAPI: Categories', () => {
  it.each([
    ['get', '/categories', [{ session: [] }]],
    ['post', '/categories', [{ session: [], csrf: [] }]],
    ['patch', '/categories/{id}', [{ session: [], csrf: [] }]],
    ['delete', '/categories/{id}', [{ session: [], csrf: [] }]],
    ['put', '/categories/{id}/hidden', [{ session: [], csrf: [] }]],
    ['delete', '/categories/{id}/hidden', [{ session: [], csrf: [] }]],
  ])('documents security and 429 on %s %s', (method, path, security) => {
    expect(operation(method, path).security).toEqual(security);
    expect(operation(method, path).responses).toHaveProperty('429');
  });

  it('documents the business errors', () => {
    expect(operation('post', '/categories').responses['409']?.description).toBe(
      'CATEGORY_NAME_TAKEN',
    );
    expect(operation('put', '/categories/{id}/hidden').responses['422']?.description).toBe(
      'CATEGORY_NOT_HIDEABLE',
    );
  });
});

describe('OpenAPI: Transactions', () => {
  it.each([
    ['get', '/transactions', [{ session: [] }]],
    ['get', '/transactions/{id}', [{ session: [] }]],
    ['post', '/transactions', [{ session: [], csrf: [] }]],
    ['patch', '/transactions/{id}', [{ session: [], csrf: [] }]],
  ])('documents security and 429 on %s %s', (method, path, security) => {
    expect(operation(method, path).security).toEqual(security);
    expect(operation(method, path).responses).toHaveProperty('429');
  });

  it('documents the business errors', () => {
    expect(operation('post', '/transactions').responses['422']?.description).toBe(
      'INSUFFICIENT_BALANCE, ACCOUNT_NOT_ACTIVE, CATEGORY_NOT_AVAILABLE, CATEGORY_TYPE_MISMATCH',
    );
  });
});

describe('OpenAPI: Transfers', () => {
  it.each([
    ['get', '/transfers', [{ session: [] }]],
    ['get', '/transfers/{id}', [{ session: [] }]],
    ['post', '/transfers', [{ session: [], csrf: [] }]],
  ])('documents security and 429 on %s %s', (method, path, security) => {
    expect(operation(method, path).security).toEqual(security);
    expect(operation(method, path).responses).toHaveProperty('429');
  });

  it('documents the business errors', () => {
    expect(operation('post', '/transfers').responses['422']?.description).toBe(
      'INSUFFICIENT_BALANCE, ACCOUNT_NOT_ACTIVE, CURRENCY_MISMATCH',
    );
  });
});
