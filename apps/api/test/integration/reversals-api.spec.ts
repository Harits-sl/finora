import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AccountsReconciliationService } from '../../src/modules/accounts/accounts-reconciliation.service.js';
import { hashPassword } from '../../src/modules/authentication/password.js';
import { testConfig } from '../support/test-config.js';
import {
  resetRateLimits,
  startTestApp,
  type TestApp,
  type TestSession,
} from './support/auth-client.js';
import { checkInvariantsAfterEach } from './support/invariants.js';

// Reversal transaksi dan transfer lewat HTTP nyata (api-endpoints.md, DEC-012, DEC-024, DEC-025,
// DEC-043, DEC-044, DEC-046) dengan PostgreSQL finora_test.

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
  data: {
    id: string;
    reason: string;
    createdAt: string;
    balance: string;
    reversal: { id: string; reason: string; createdAt: string } | null;
  };
  code?: string;
  errors?: Record<string, string[]>;
}

type Kind = 'transactions' | 'transfers';

async function createUser(): Promise<TestUser> {
  const email = `rev-${randomUUID()}@example.test`;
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
): Promise<{ status: number; body: Body }> {
  const response = await testApp.request(method, path, {
    session: user?.session,
    body,
    headers: method === 'POST' ? { 'Idempotency-Key': randomUUID() } : {},
  });
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : {}) as Body };
}

async function created(user: TestUser, path: string, body: unknown): Promise<string> {
  const response = await call(user, 'POST', path, body);
  expect(response.status).toBe(201);
  return response.body.data.id;
}

const openAccount = (user: TestUser, openingBalance = '100000') =>
  created(user, '/accounts', { name: 'Rekening', type: 'BANK', openingBalance });

async function record(
  user: TestUser,
  accountId: string,
  type: 'INCOME' | 'EXPENSE',
  amount: string,
): Promise<string> {
  const category = await testApp.prisma.category.findUniqueOrThrow({
    where: { systemKey: type === 'INCOME' ? 'SALARY' : 'FOOD_AND_DRINK' },
  });
  return created(user, '/transactions', { accountId, categoryId: category.id, type, amount });
}

const move = (user: TestUser, fromAccountId: string, toAccountId: string, amount: string) =>
  created(user, '/transfers', { fromAccountId, toAccountId, amount });

const reverse = (user: TestUser | null, kind: Kind, id: string, body?: unknown) =>
  call(user, 'POST', `/${kind}/${id}/reversal`, body ?? { reason: 'Salah catat' });

const balanceOf = async (user: TestUser, accountId: string) =>
  (await call(user, 'GET', `/accounts/${accountId}`)).body.data.balance;

const reversalEntries = (userId: string) =>
  testApp.prisma.ledgerEntry.findMany({
    where: { userId, entryType: 'REVERSAL' },
    orderBy: { direction: 'asc' },
  });

const reversalCount = (userId: string) => testApp.prisma.reversal.count({ where: { userId } });

/** Saldo = ledger dan invariant ledger untuk seluruh data pengguna (P-17). */
async function expectConsistent(userId: string): Promise<void> {
  const reconciliation = testApp.app.get(AccountsReconciliationService);
  expect(await reconciliation.reconcileBalances(testApp.prisma, { userId })).toEqual([]);
  expect(await reconciliation.findInvariantViolations(testApp.prisma, { userId })).toEqual([]);
}

describe('POST /transactions/{id}/reversal', () => {
  it.each([
    ['EXPENSE', 'CREDIT'],
    ['INCOME', 'DEBIT'],
  ] as const)(
    'reverses an %s with a %s entry and restores the balance',
    async (type, direction) => {
      const user = await createUser();
      const accountId = await openAccount(user);
      const id = await record(user, accountId, type, '25000');
      const before = Date.now();

      const response = await reverse(user, 'transactions', id, { reason: '  Salah nominal  ' });

      expect(response.status).toBe(201);
      const { data } = response.body;
      expect(Object.keys(data).sort()).toEqual(['createdAt', 'id', 'reason']);
      expect(data.reason).toBe('Salah nominal');
      expect(new Date(data.createdAt).getTime()).toBeGreaterThanOrEqual(before);
      expect(await balanceOf(user, accountId)).toBe('100000.0000');
      const entries = await reversalEntries(user.id);
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({ accountId, direction, reversalId: data.id });
      // Waktu efektif entry sama dengan waktu reversal dibuat (DEC-041).
      expect(entries[0]?.effectiveAt.toISOString()).toBe(data.createdAt);
      expect((await call(user, 'GET', `/transactions/${id}`)).body.data.reversal).toEqual(data);
      await expectConsistent(user.id);
    },
  );

  it('refuses a second reversal', async () => {
    const user = await createUser();
    const accountId = await openAccount(user);
    const id = await record(user, accountId, 'EXPENSE', '25000');
    expect((await reverse(user, 'transactions', id)).status).toBe(201);

    const again = await reverse(user, 'transactions', id);

    expect(again.status).toBe(409);
    expect(again.body.code).toBe('ALREADY_REVERSED');
    expect(await balanceOf(user, accountId)).toBe('100000.0000');
  });

  it('reverses only once when requested concurrently', async () => {
    const user = await createUser();
    const accountId = await openAccount(user);
    const id = await record(user, accountId, 'EXPENSE', '25000');

    const results = await Promise.all([1, 2, 3, 4].map(() => reverse(user, 'transactions', id)));

    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409, 409]);
    expect(await reversalCount(user.id)).toBe(1);
    expect(await reversalEntries(user.id)).toHaveLength(1);
    expect(await balanceOf(user, accountId)).toBe('100000.0000');
    await expectConsistent(user.id);
  });

  it('refuses when the balance would become negative, leaving nothing behind', async () => {
    const user = await createUser();
    const accountId = await openAccount(user, '0');
    const income = await record(user, accountId, 'INCOME', '25000');
    await record(user, accountId, 'EXPENSE', '10000');

    const response = await reverse(user, 'transactions', income);

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('INSUFFICIENT_BALANCE');
    expect(await reversalCount(user.id)).toBe(0);
    expect(await balanceOf(user, accountId)).toBe('15000.0000');
    await expectConsistent(user.id);
  });

  it('refuses for a deleted account, leaving nothing behind', async () => {
    const user = await createUser();
    const accountId = await openAccount(user, '25000');
    const id = await record(user, accountId, 'EXPENSE', '25000');
    expect((await call(user, 'DELETE', `/accounts/${accountId}`)).status).toBe(204);

    const response = await reverse(user, 'transactions', id);

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('ACCOUNT_NOT_ACTIVE');
    expect(await reversalCount(user.id)).toBe(0);
  });

  it('keeps a reversed transaction read-only', async () => {
    const user = await createUser();
    const accountId = await openAccount(user);
    const id = await record(user, accountId, 'EXPENSE', '25000');
    await reverse(user, 'transactions', id);

    const response = await call(user, 'PATCH', `/transactions/${id}`, { note: 'ubah' });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('ALREADY_REVERSED');
  });
});

describe('POST /transfers/{id}/reversal', () => {
  it('reverses both sides atomically', async () => {
    const user = await createUser();
    const from = await openAccount(user);
    const to = await openAccount(user, '0');
    const id = await move(user, from, to, '40000');

    const response = await reverse(user, 'transfers', id);

    expect(response.status).toBe(201);
    expect(await balanceOf(user, from)).toBe('100000.0000');
    expect(await balanceOf(user, to)).toBe('0.0000');
    const entries = await reversalEntries(user.id);
    expect(entries.map((e) => [e.accountId, e.direction])).toEqual(
      expect.arrayContaining([
        [from, 'CREDIT'],
        [to, 'DEBIT'],
      ]),
    );
    expect(entries).toHaveLength(2);
    expect((await call(user, 'GET', `/transfers/${id}`)).body.data.reversal).toEqual(
      response.body.data,
    );
    await expectConsistent(user.id);
  });

  it('changes neither side when the destination has already spent the money', async () => {
    const user = await createUser();
    const from = await openAccount(user);
    const to = await openAccount(user, '0');
    const id = await move(user, from, to, '40000');
    await record(user, to, 'EXPENSE', '1000');

    const response = await reverse(user, 'transfers', id);

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('INSUFFICIENT_BALANCE');
    expect(await balanceOf(user, from)).toBe('60000.0000');
    expect(await balanceOf(user, to)).toBe('39000.0000');
    expect(await reversalCount(user.id)).toBe(0);
    await expectConsistent(user.id);
  });

  it('refuses when either account is deleted', async () => {
    const user = await createUser();
    const from = await openAccount(user, '40000');
    const to = await openAccount(user, '0');
    const id = await move(user, from, to, '40000');
    expect((await call(user, 'DELETE', `/accounts/${from}`)).status).toBe(204);

    const response = await reverse(user, 'transfers', id);

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('ACCOUNT_NOT_ACTIVE');
    expect(await balanceOf(user, to)).toBe('40000.0000');
    expect(await reversalCount(user.id)).toBe(0);
  });

  it('reverses only once when requested concurrently', async () => {
    const user = await createUser();
    const from = await openAccount(user);
    const to = await openAccount(user, '0');
    const id = await move(user, from, to, '40000');

    const results = await Promise.all([1, 2, 3, 4].map(() => reverse(user, 'transfers', id)));

    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409, 409]);
    expect(await reversalEntries(user.id)).toHaveLength(2);
    expect(await balanceOf(user, from)).toBe('100000.0000');
    await expectConsistent(user.id);
  });
});

describe.each(['transactions', 'transfers'] as const)('reversal request on %s', (kind) => {
  async function source(): Promise<{ user: TestUser; id: string }> {
    const user = await createUser();
    const from = await openAccount(user);
    const id =
      kind === 'transactions'
        ? await record(user, from, 'EXPENSE', '1000')
        : await move(user, from, await openAccount(user, '0'), '1000');
    return { user, id };
  }

  it.each([
    ['missing', {}, 'reason'],
    ['blank', { reason: '   ' }, 'reason'],
    ['too long', { reason: 'a'.repeat(501) }, 'reason'],
    ['with an emoji', { reason: 'salah \u{1F600}' }, 'reason'],
    ['with a time', { reason: 'salah', createdAt: '2020-01-01T00:00:00Z' }, 'createdAt'],
  ])('rejects a body that is %s', async (_label, body, field) => {
    const { user, id } = await source();

    const response = await reverse(user, kind, id, body);

    expect(response.status).toBe(400);
    expect(response.body.errors).toHaveProperty(field);
    expect(await reversalCount(user.id)).toBe(0);
  });

  it('accepts a multi-line reason of 500 characters', async () => {
    const { user, id } = await source();
    const reason = `a\n${'b'.repeat(498)}`;

    expect((await reverse(user, kind, id, { reason })).body.data.reason).toBe(reason);
  });

  it('hides another user’s record and an unknown id', async () => {
    const { user, id } = await source();
    const stranger = await createUser();

    for (const target of [id, randomUUID(), 'bukan-uuid']) {
      const response = await reverse(stranger, kind, target);
      expect(response.status).toBe(404);
      expect(response.body.code).toBe('NOT_FOUND');
    }
    expect(await reversalCount(user.id)).toBe(0);
  });

  it('requires a session and a CSRF token', async () => {
    const { user, id } = await source();

    expect((await reverse(null, kind, id)).status).toBe(401);
    const noCsrf = { ...user, session: { ...user.session, csrf: undefined } };
    const response = await reverse(noCsrf as unknown as TestUser, kind, id);
    expect(response.status).toBe(403);
    expect(await reversalCount(user.id)).toBe(0);
  });
});
