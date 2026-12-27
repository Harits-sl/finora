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

// Endpoint Transactions lewat HTTP nyata (api-endpoints.md, DEC-024, DEC-029, DEC-033, DEC-037,
// DEC-040, DEC-041, DEC-044, DEC-046, DEC-054) dengan PostgreSQL finora_test.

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

interface Item {
  id: string;
  amount: string;
  type: string;
  note: string | null;
  balance: string;
  occurredAt: string;
  updatedAt: string;
  account: { id: string; name: string; isDeleted: boolean };
  category: { id: string; name: string; isDeleted: boolean };
  reversal: unknown;
}

interface Body {
  data: Item & Item[];
  meta: { totalItems: number };
  code?: string;
  errors?: Record<string, string[]>;
}

async function createUser(): Promise<TestUser> {
  const email = `trx-${randomUUID()}@example.test`;
  const user = await testApp.prisma.user.create({
    data: { email, displayName: 'Budi', passwordHash, emailVerifiedAt: new Date() },
  });
  track(user.id);
  return { id: user.id, session: await testApp.login(email, PASSWORD) };
}

async function call(
  user: TestUser | null,
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<{ status: number; body: Body }> {
  const response = await testApp.request(method, path, { session: user?.session, body, headers });
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : {}) as Body };
}

async function openAccount(user: TestUser, openingBalance = '100000'): Promise<string> {
  const response = await call(
    user,
    'POST',
    '/accounts',
    { name: 'Rekening', type: 'BANK', openingBalance },
    { 'Idempotency-Key': randomUUID() },
  );
  expect(response.status).toBe(201);
  return response.body.data.id;
}

async function systemCategory(systemKey: string): Promise<string> {
  const category = await testApp.prisma.category.findUniqueOrThrow({ where: { systemKey } });
  return category.id;
}

async function ownCategory(user: TestUser, name = 'Kopi'): Promise<string> {
  const response = await call(user, 'POST', '/categories', { name, type: 'EXPENSE' });
  expect(response.status).toBe(201);
  return response.body.data.id;
}

async function spend(
  user: TestUser,
  accountId: string,
  overrides: Record<string, unknown> = {},
  key: string = randomUUID(),
) {
  return call(
    user,
    'POST',
    '/transactions',
    {
      accountId,
      categoryId: await systemCategory('FOOD_AND_DRINK'),
      type: 'EXPENSE',
      amount: '25000',
      ...overrides,
    },
    { 'Idempotency-Key': key },
  );
}

async function balanceOf(user: TestUser, accountId: string): Promise<string> {
  return (await call(user, 'GET', `/accounts/${accountId}`)).body.data.balance;
}

/** Jumlah baris finansial pengguna, untuk membuktikan penolakan tidak meninggalkan apa pun. */
async function rowCounts(user: TestUser) {
  const where = { userId: user.id };
  return {
    transactions: await testApp.prisma.transaction.count({ where }),
    ledger: await testApp.prisma.ledgerEntry.count({ where }),
    keys: await testApp.prisma.idempotencyKey.count({
      where: { ...where, operation: 'CREATE_TRANSACTION' },
    }),
  };
}

async function expectReconciled(accountId: string): Promise<void> {
  const account = await testApp.prisma.account.findUniqueOrThrow({ where: { id: accountId } });
  const entries = await testApp.prisma.ledgerEntry.findMany({ where: { accountId } });
  const total = entries.reduce(
    (sum, entry) => sum + Number(entry.amount) * (entry.direction === 'CREDIT' ? 1 : -1),
    0,
  );
  expect(Number(account.balance)).toBe(total);
}

describe('POST /transactions', () => {
  it('records an expense and an income and moves the balance with the ledger', async () => {
    const user = await createUser();
    const accountId = await openAccount(user);

    const expense = await spend(user, accountId, { note: '  Makan siang  ' });
    const income = await spend(user, accountId, {
      type: 'INCOME',
      categoryId: await systemCategory('SALARY'),
      amount: '10000.5',
    });

    expect(expense.status).toBe(201);
    expect(expense.body.data).toMatchObject({
      type: 'EXPENSE',
      amount: '25000.0000',
      note: 'Makan siang',
      account: { id: accountId, name: 'Rekening', isDeleted: false },
      category: { name: 'Makanan & Minuman', isDeleted: false },
      reversal: null,
    });
    expect(income.status).toBe(201);
    expect(await balanceOf(user, accountId)).toBe('85000.5000');
    await expectReconciled(accountId);
  });

  it('rejects an expense above the balance and leaves nothing behind', async () => {
    const user = await createUser();
    const accountId = await openAccount(user);
    const before = await rowCounts(user);

    const response = await spend(user, accountId, { amount: '100000.0001' });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('INSUFFICIENT_BALANCE');
    expect(await rowCounts(user)).toEqual(before);
    expect(await balanceOf(user, accountId)).toBe('100000.0000');
  });

  it('lets concurrent expenses spend the balance only once', async () => {
    const user = await createUser();
    const accountId = await openAccount(user);

    const responses = await Promise.all(
      Array.from({ length: 6 }, () => spend(user, accountId, { amount: '40000' })),
    );

    expect(responses.map((response) => response.status).sort()).toEqual([
      201, 201, 422, 422, 422, 422,
    ]);
    expect(await balanceOf(user, accountId)).toBe('20000.0000');
    await expectReconciled(accountId);
  });

  it('replays the same key once and rejects a different body', async () => {
    const user = await createUser();
    const accountId = await openAccount(user);
    const key = randomUUID();

    const [first, second] = await Promise.all([
      spend(user, accountId, {}, key),
      spend(user, accountId, {}, key),
    ]);
    const changed = await spend(user, accountId, { amount: '1' }, key);

    expect(second.body.data.id).toBe(first.body.data.id);
    expect(changed.status).toBe(409);
    expect(changed.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await balanceOf(user, accountId)).toBe('75000.0000');
    expect((await call(user, 'POST', '/transactions', {})).status).toBe(400);
  });

  it.each([
    ['amount', '0'],
    ['amount', 25000],
    ['occurredAt', '2999-01-01T00:00:00Z'],
    ['occurredAt', '2026-01-01'],
    ['note', 'x'.repeat(501)],
    ['note', 'kopi ☕'],
    ['note', 'a\u0000b'],
    ['categoryId', null],
    ['type', 'TRANSFER'],
  ])('rejects %s = %j with 400', async (field, value) => {
    const user = await createUser();
    const accountId = await openAccount(user);

    const response = await spend(user, accountId, { [field]: value });

    expect(response.status).toBe(400);
    expect(response.body.errors).toHaveProperty(field);
    expect((await rowCounts(user)).transactions).toBe(0);
  });

  it('accepts a multi-line note and a backdated time before the account existed', async () => {
    const user = await createUser();
    const accountId = await openAccount(user);

    const response = await spend(user, accountId, {
      note: 'baris satu\nbaris dua',
      occurredAt: '2020-01-01T10:00:00+07:00',
    });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      note: 'baris satu\nbaris dua',
      occurredAt: '2020-01-01T03:00:00.000Z',
    });
  });

  it('isolates accounts and categories of other users', async () => {
    const [user, other] = [await createUser(), await createUser()];
    const accountId = await openAccount(user);
    const theirAccount = await openAccount(other);

    for (const response of [
      await spend(user, theirAccount),
      await spend(user, accountId, { categoryId: await ownCategory(other) }),
    ]) {
      expect(response.status).toBe(404);
    }
    expect(await balanceOf(other, theirAccount)).toBe('100000.0000');
    expect((await rowCounts(user)).transactions).toBe(0);
    expect((await spend(user, accountId)).status).toBe(201);
    expect((await call(null, 'GET', '/transactions')).status).toBe(401);
  });

  it('rejects unusable accounts and categories with their business codes', async () => {
    const user = await createUser();
    const accountId = await openAccount(user);
    const emptied = await openAccount(user, '0');
    await call(user, 'DELETE', `/accounts/${emptied}`);
    const removed = await ownCategory(user);
    await call(user, 'DELETE', `/categories/${removed}`);
    const hidden = await systemCategory('HEALTH');
    await call(user, 'PUT', `/categories/${hidden}/hidden`);

    const cases = [
      [await spend(user, emptied), 'ACCOUNT_NOT_ACTIVE'],
      [await spend(user, accountId, { categoryId: removed }), 'CATEGORY_NOT_AVAILABLE'],
      [await spend(user, accountId, { categoryId: hidden }), 'CATEGORY_NOT_AVAILABLE'],
      [
        await spend(user, accountId, { categoryId: await systemCategory('SALARY') }),
        'CATEGORY_TYPE_MISMATCH',
      ],
    ] as const;

    for (const [response, code] of cases) {
      expect(response.status).toBe(422);
      expect(response.body.code).toBe(code);
    }
    expect((await rowCounts(user)).transactions).toBe(0);
  });
});

describe('GET /transactions', () => {
  it('orders by occurredAt and applies every filter', async () => {
    const user = await createUser();
    const first = await openAccount(user);
    const second = await openAccount(user);
    await spend(user, first, { note: 'Kopi 100% arabika', occurredAt: '2026-03-01T10:00:00Z' });
    await spend(user, second, { note: 'Kopi 1000', occurredAt: '2026-03-03T10:00:00Z' });
    await spend(user, first, {
      type: 'INCOME',
      categoryId: await systemCategory('BONUS'),
      occurredAt: '2026-03-02T10:00:00Z',
    });
    const total = async (query: string) =>
      (await call(user, 'GET', `/transactions?${query}`)).body.meta.totalItems;

    const all = (await call(user, 'GET', '/transactions')).body.data;

    expect(all.map((item) => item.occurredAt.slice(8, 10))).toEqual(['03', '02', '01']);
    expect(await total('type=INCOME')).toBe(1);
    expect(await total(`accountId=${first}`)).toBe(2);
    expect(await total(`categoryId=${await systemCategory('BONUS')}`)).toBe(1);
    expect(await total('search=KOPI')).toBe(2);
    // `%` dan `_` dicari apa adanya, bukan sebagai wildcard.
    expect(await total('search=100%25')).toBe(1);
    expect(await total('search=_')).toBe(0);
    expect(await total('search=%5C')).toBe(0);
  });

  it.each([
    ['Asia/Jakarta', '2026-04-30T17:00:00Z'],
    ['Asia/Makassar', '2026-04-30T16:00:00Z'],
    ['Asia/Jayapura', '2026-04-30T15:00:00Z'],
  ])('cuts the day at local midnight in %s', async (timezone, midnight) => {
    const user = await createUser();
    await testApp.prisma.user.update({ where: { id: user.id }, data: { timezone } });
    const accountId = await openAccount(user);
    const justBefore = new Date(Date.parse(midnight) - 1).toISOString();
    await spend(user, accountId, { occurredAt: justBefore, note: 'april' });
    await spend(user, accountId, { occurredAt: midnight, note: 'mei' });
    const notes = async (query: string) =>
      (await call(user, 'GET', `/transactions?${query}`)).body.data.map((item) => item.note);

    expect(await notes('dateFrom=2026-05-01')).toEqual(['mei']);
    expect(await notes('dateTo=2026-04-30')).toEqual(['april']);
    expect(await notes('dateFrom=2026-05-01&dateTo=2026-05-01')).toEqual(['mei']);
  });

  it('validates the query and hides other users’ resources', async () => {
    const [user, other] = [await createUser(), await createUser()];
    const theirAccount = await openAccount(other);

    for (const query of [
      'dateFrom=2026-02-30',
      'dateFrom=2026-05-02&dateTo=2026-05-01',
      'accountId=abc',
      'pageSize=101',
    ]) {
      expect((await call(user, 'GET', `/transactions?${query}`)).status, query).toBe(400);
    }
    expect((await call(user, 'GET', `/transactions?accountId=${theirAccount}`)).status).toBe(404);
    expect(
      (await call(user, 'GET', `/transactions?categoryId=${await ownCategory(other)}`)).status,
    ).toBe(404);
  });

  it('keeps showing deleted accounts and categories, and still filters by them', async () => {
    const user = await createUser();
    const accountId = await openAccount(user, '25000');
    const categoryId = await ownCategory(user);
    const { id } = (await spend(user, accountId, { categoryId })).body.data;
    await call(user, 'DELETE', `/categories/${categoryId}`);
    await call(user, 'DELETE', `/accounts/${accountId}`);

    const detail = (await call(user, 'GET', `/transactions/${id}`)).body.data;
    const filtered = await call(
      user,
      'GET',
      `/transactions?accountId=${accountId}&categoryId=${categoryId}`,
    );

    expect(detail.account.isDeleted).toBe(true);
    expect(detail.category).toMatchObject({ name: 'Kopi', isDeleted: true });
    expect(filtered.body.meta.totalItems).toBe(1);
    expect((await call(await createUser(), 'GET', `/transactions/${id}`)).status).toBe(404);
  });
});

describe('PATCH /transactions/{id}', () => {
  async function recorded(user: TestUser) {
    const accountId = await openAccount(user);
    const categoryId = await ownCategory(user);
    const { data } = (await spend(user, accountId, { categoryId, note: 'awal' })).body;
    return { accountId, categoryId, transaction: data };
  }

  it('edits note and category without touching the ledger or balance', async () => {
    const user = await createUser();
    const { accountId, transaction } = await recorded(user);
    const before = await rowCounts(user);

    const response = await call(user, 'PATCH', `/transactions/${transaction.id}`, {
      note: null,
      categoryId: await systemCategory('SHOPPING'),
    });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ note: null, category: { name: 'Belanja' } });
    expect(response.body.data.updatedAt > transaction.updatedAt).toBe(true);
    expect(await rowCounts(user)).toEqual(before);
    expect(await balanceOf(user, accountId)).toBe('75000.0000');
  });

  it('still edits the note when the unchanged category is no longer available', async () => {
    const user = await createUser();
    const { categoryId, transaction } = await recorded(user);
    await call(user, 'DELETE', `/categories/${categoryId}`);

    const response = await call(user, 'PATCH', `/transactions/${transaction.id}`, {
      note: 'baru',
      categoryId,
    });

    expect(response.status).toBe(200);
    expect(response.body.data.note).toBe('baru');
  });

  it('rejects financial fields, a wrong category, other users, and reversed transactions', async () => {
    const user = await createUser();
    const { transaction } = await recorded(user);
    const path = `/transactions/${transaction.id}`;

    for (const body of [{ amount: '1' }, { categoryId: null }]) {
      expect((await call(user, 'PATCH', path, body)).status).toBe(400);
    }
    const mismatch = await call(user, 'PATCH', path, {
      categoryId: await systemCategory('SALARY'),
    });
    expect(mismatch.body.code).toBe('CATEGORY_TYPE_MISMATCH');
    expect((await call(await createUser(), 'PATCH', path, { note: 'x' })).status).toBe(404);

    expect((await call(user, 'POST', `${path}/reversal`, { reason: 'salah catat' })).status).toBe(
      201,
    );
    const reversed = await call(user, 'PATCH', path, { note: 'x' });
    expect(reversed.status).toBe(409);
    expect(reversed.body.code).toBe('ALREADY_REVERSED');
    expect((await call(user, 'GET', path)).body.data.reversal).toMatchObject({
      reason: 'salah catat',
    });
  });
});

describe('input yang lolos bentuk tetapi salah arti', () => {
  it.each(['2026-01-01T10Z', '20260101T100000Z', '2026-060T10:00:00Z', '2026-01-01T10:00:00,5Z'])(
    'rejects the instant %s on occurredAt and asOf',
    async (instant) => {
      const user = await createUser();
      const accountId = await openAccount(user);

      const created = await spend(user, accountId, { occurredAt: instant });
      const balance = await call(
        user,
        'GET',
        `/accounts/${accountId}/balance?asOf=${encodeURIComponent(instant)}`,
      );

      expect(created.status).toBe(400);
      expect(balance.status).toBe(400);
    },
  );

  it('treats upper-case UUIDs as the same resource', async () => {
    const user = await createUser();
    const accountId = await openAccount(user);
    const categoryId = await ownCategory(user);

    const created = await spend(user, accountId.toUpperCase(), {
      categoryId: categoryId.toUpperCase(),
    });
    expect(created.status).toBe(201);

    await call(user, 'DELETE', `/categories/${categoryId}`);
    const patched = await call(user, 'PATCH', `/transactions/${created.body.data.id}`, {
      note: 'baru',
      categoryId: categoryId.toUpperCase(),
    });
    expect(patched.status).toBe(200);
  });

  it('does not let invisible selectors bypass the note length', async () => {
    const user = await createUser();
    const accountId = await openAccount(user);

    const response = await spend(user, accountId, { note: 'a\uFE0E'.repeat(500) });

    expect(response.status).toBe(400);
    expect(response.body.errors).toHaveProperty('note');
  });
});
