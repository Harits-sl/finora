import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hashPassword } from '../../src/modules/authentication/password.js';
import { testConfig } from '../support/test-config.js';
import {
  resetRateLimits,
  startTestApp,
  type TestApp,
  type TestSession,
} from './support/auth-client.js';
import { checkInvariantsAfterEach } from './support/invariants.js';

// Integritas menyeluruh seluruh endpoint finansial (tahap 3.7, DEC-054): ownership isolation,
// invariant ledger (P-17), dan operasi campuran bersamaan, dengan PostgreSQL finora_test.

const PASSWORD = 'kata sandi yang panjang';

let testApp: TestApp;
let passwordHash: string;

beforeAll(async () => {
  testApp = await startTestApp(testConfig());
  passwordHash = await hashPassword(PASSWORD);
});

afterAll(() => testApp.close());
beforeEach(() => resetRateLimits(testApp.app));
const track = checkInvariantsAfterEach(() => testApp);

interface TestUser {
  id: string;
  session: TestSession;
}

interface Body {
  data: { id: string; balance: string } & { id: string }[];
}

async function createUser(): Promise<TestUser> {
  const email = `integrity-${randomUUID()}@example.test`;
  const user = await testApp.prisma.user.create({
    data: { email, displayName: 'Budi', passwordHash, emailVerifiedAt: new Date() },
  });
  track(user.id);
  return { id: user.id, session: await testApp.login(email, PASSWORD) };
}

async function call(
  user: TestUser,
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; body: Body }> {
  const response = await testApp.request(method, path, {
    session: user.session,
    body,
    headers: method === 'POST' ? { 'Idempotency-Key': randomUUID() } : {},
  });
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : {}) as Body };
}

async function created(user: TestUser, path: string, body: unknown): Promise<string> {
  const response = await call(user, 'POST', path, body);
  expect(response.status, `POST ${path}`).toBe(201);
  return response.body.data.id;
}

async function systemCategory(systemKey: string): Promise<string> {
  return (await testApp.prisma.category.findUniqueOrThrow({ where: { systemKey } })).id;
}

interface Owned {
  user: TestUser;
  session: string;
  account: string;
  otherAccount: string;
  category: string;
  transaction: string;
  transfer: string;
}

async function owner(): Promise<Owned> {
  const user = await createUser();
  const account = await created(user, '/accounts', {
    name: 'Utama',
    type: 'BANK',
    openingBalance: '100000',
  });
  const otherAccount = await created(user, '/accounts', { name: 'Cadangan', type: 'CASH' });
  const category = await created(user, '/categories', { name: 'Kopi', type: 'EXPENSE' });
  const transaction = await created(user, '/transactions', {
    accountId: account,
    categoryId: category,
    type: 'EXPENSE',
    amount: '1000',
  });
  const transfer = await created(user, '/transfers', {
    fromAccountId: account,
    toAccountId: otherAccount,
    amount: '5000',
  });
  const { id: session } = await testApp.prisma.session.findFirstOrThrow({
    where: { userId: user.id },
  });
  return { user, session, account, otherAccount, category, transaction, transfer };
}

/** Seluruh baris milik pengguna, untuk membuktikan orang lain tidak mengubah apa pun. */
async function snapshot(userId: string) {
  const where = { userId };
  const orderBy = { id: 'asc' } as const;
  return {
    accounts: await testApp.prisma.account.findMany({ where, orderBy }),
    categories: await testApp.prisma.category.findMany({ where, orderBy }),
    transactions: await testApp.prisma.transaction.findMany({ where, orderBy }),
    transfers: await testApp.prisma.transfer.findMany({ where, orderBy }),
    reversals: await testApp.prisma.reversal.findMany({ where, orderBy }),
    ledger: await testApp.prisma.ledgerEntry.findMany({ where, orderBy }),
    hidden: await testApp.prisma.hiddenCategory.findMany({ where }),
    revokedSessions: await testApp.prisma.session.count({
      where: { userId, revokedAt: { not: null } },
    }),
  };
}

type Attempt = (a: Owned, b: Owned) => [path: string, body?: unknown];

/** Setiap operasi yang menunjuk data milik pengguna: `b` mencoba memakai data milik `a`. */
const BY_ID: Record<string, Attempt> = {
  'GET /accounts/{id}': (a) => [`/accounts/${a.account}`],
  'PATCH /accounts/{id}': (a) => [`/accounts/${a.account}`, { name: 'Diambil alih' }],
  'DELETE /accounts/{id}': (a) => [`/accounts/${a.otherAccount}`],
  'GET /accounts/{id}/balance': (a) => [`/accounts/${a.account}/balance`],
  'GET /accounts/{id}/ledger-entries': (a) => [`/accounts/${a.account}/ledger-entries`],
  'PATCH /categories/{id}': (a) => [`/categories/${a.category}`, { name: 'Diambil alih' }],
  'DELETE /categories/{id}': (a) => [`/categories/${a.category}`],
  'PUT /categories/{id}/hidden': (a) => [`/categories/${a.category}/hidden`],
  'DELETE /categories/{id}/hidden': (a) => [`/categories/${a.category}/hidden`],
  'GET /transactions/{id}': (a) => [`/transactions/${a.transaction}`],
  'PATCH /transactions/{id}': (a) => [`/transactions/${a.transaction}`, { note: 'ubah' }],
  'POST /transactions/{id}/reversal': (a) => [
    `/transactions/${a.transaction}/reversal`,
    { reason: 'bukan milik saya' },
  ],
  'GET /transfers/{id}': (a) => [`/transfers/${a.transfer}`],
  'POST /transfers/{id}/reversal': (a) => [
    `/transfers/${a.transfer}/reversal`,
    { reason: 'bukan milik saya' },
  ],
  'DELETE /auth/sessions/{id}': (a) => [`/auth/sessions/${a.session}`],
};

/** Operasi yang menerima ID di body atau query. */
const BY_REFERENCE: [operation: string, label: string, attempt: Attempt][] = [
  [
    'POST /transactions',
    'account',
    (a, b) => [
      '/transactions',
      { accountId: a.account, categoryId: b.category, type: 'EXPENSE', amount: '1' },
    ],
  ],
  [
    'POST /transactions',
    'category',
    (a, b) => [
      '/transactions',
      { accountId: b.account, categoryId: a.category, type: 'EXPENSE', amount: '1' },
    ],
  ],
  [
    'PATCH /transactions/{id}',
    'category',
    (a, b) => [`/transactions/${b.transaction}`, { categoryId: a.category }],
  ],
  [
    'POST /transfers',
    'source account',
    (a, b) => ['/transfers', { fromAccountId: a.account, toAccountId: b.account, amount: '1' }],
  ],
  [
    'POST /transfers',
    'destination account',
    (a, b) => ['/transfers', { fromAccountId: b.account, toAccountId: a.account, amount: '1' }],
  ],
  ['GET /transactions', 'account filter', (a) => [`/transactions?accountId=${a.account}`]],
  ['GET /transactions', 'category filter', (a) => [`/transactions?categoryId=${a.category}`]],
];

const LISTS = ['/accounts', '/categories', '/transactions', '/transfers', '/auth/sessions'];

/** Operasi tanpa referensi ke data pengguna lain; alasannya wajib jelas. */
const NOT_APPLICABLE = [
  // Publik atau hanya menyangkut akun pemanggil sendiri.
  'POST /auth/register',
  'POST /auth/email-verification/confirm',
  'POST /auth/email-verification/resend',
  'POST /auth/login',
  'POST /auth/logout',
  'GET /auth/me',
  'POST /auth/password/forgot',
  'POST /auth/password/reset',
  'POST /auth/password/change',
  // Membuat data baru tanpa ID rujukan.
  'POST /accounts',
  'POST /categories',
];

function send(b: Owned, operation: string, attempt: [string, unknown?]) {
  return call(b.user, operation.split(' ')[0] as string, attempt[0], attempt[1]);
}

describe('ownership isolation across every endpoint', () => {
  let a: Owned;
  let b: Owned;
  beforeAll(async () => {
    resetRateLimits(testApp.app);
    a = await owner();
    b = await owner();
  });

  it('covers every documented operation', async () => {
    const response = await testApp.request('GET', '/docs/openapi.json');
    const { paths } = (await response.json()) as { paths: Record<string, object> };
    const documented = Object.entries(paths).flatMap(([path, operations]) =>
      Object.keys(operations).map(
        (method) => `${method.toUpperCase()} ${path.replace('/api/v1', '')}`,
      ),
    );
    const covered = new Set([
      ...Object.keys(BY_ID),
      ...BY_REFERENCE.map(([operation]) => operation),
      ...LISTS.map((path) => `GET ${path}`),
      ...NOT_APPLICABLE,
    ]);

    expect(documented.filter((operation) => !covered.has(operation))).toEqual([]);
    expect([...covered].filter((operation) => !documented.includes(operation))).toEqual([]);
  });

  it.each(Object.entries(BY_ID))(
    'hides another user’s record on %s',
    async (operation, attempt) => {
      const before = await snapshot(a.user.id);

      expect((await send(b, operation, attempt(a, b))).status).toBe(404);

      expect(await snapshot(a.user.id)).toEqual(before);
    },
  );

  it.each(BY_REFERENCE)(
    'refuses another user’s ID on %s (%s)',
    async (operation, _label, attempt) => {
      const before = [await snapshot(a.user.id), await snapshot(b.user.id)];

      expect((await send(b, operation, attempt(a, b))).status).toBe(404);

      expect([await snapshot(a.user.id), await snapshot(b.user.id)]).toEqual(before);
    },
  );

  it.each(LISTS)('lists only the caller’s own records on GET %s', async (path) => {
    const response = await call(b.user, 'GET', path);

    expect(response.status).toBe(200);
    const listed = JSON.stringify(response.body);
    for (const id of [
      a.account,
      a.otherAccount,
      a.category,
      a.transaction,
      a.transfer,
      a.session,
    ]) {
      expect(listed).not.toContain(id);
    }
  });
});

describe('mixed financial operations at the same time', () => {
  it('keeps every balance equal to its ledger and never negative', async () => {
    const user = await createUser();
    const open = (openingBalance: string) =>
      created(user, '/accounts', { name: 'Rekening', type: 'BANK', openingBalance });
    const [x, y, z] = [await open('50000'), await open('30000'), await open('0')];
    const expense = await systemCategory('FOOD_AND_DRINK');
    const income = await systemCategory('SALARY');
    const spend = (accountId: string, amount: string) =>
      call(user, 'POST', '/transactions', {
        accountId,
        categoryId: expense,
        type: 'EXPENSE',
        amount,
      });
    const earn = (accountId: string, amount: string) =>
      call(user, 'POST', '/transactions', {
        accountId,
        categoryId: income,
        type: 'INCOME',
        amount,
      });
    const move = (fromAccountId: string, toAccountId: string, amount: string) =>
      call(user, 'POST', '/transfers', { fromAccountId, toAccountId, amount });
    const reverse = (kind: string, id: string) =>
      call(user, 'POST', `/${kind}/${id}/reversal`, { reason: 'uji' });
    const salary = (await earn(z, '20000')).body.data.id;
    const moved = (await move(x, y, '10000')).body.data.id;

    const results = await Promise.all([
      spend(x, '30000'),
      spend(x, '30000'),
      spend(y, '35000'),
      spend(z, '15000'),
      earn(x, '5000'),
      move(y, z, '20000'),
      move(z, x, '20000'),
      move(x, y, '25000'),
      reverse('transactions', salary),
      reverse('transfers', moved),
      reverse('transfers', moved),
    ]);

    // Hanya penolakan bisnis yang boleh terjadi, tidak pernah deadlock atau `500`.
    for (const result of results) {
      expect([201, 409, 422]).toContain(result.status);
    }
    const accounts = await testApp.prisma.account.findMany({ where: { userId: user.id } });
    for (const account of accounts) {
      expect(account.balance.isNegative()).toBe(false);
    }
  });
});
