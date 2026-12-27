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

// Endpoint Transfers lewat HTTP nyata (api-endpoints.md, DEC-010, DEC-029, DEC-033, DEC-041,
// DEC-044, DEC-046, DEC-054) dengan PostgreSQL finora_test.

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
  balance: string;
  note: string | null;
  occurredAt: string;
  entryType: string;
  direction: string;
  transferId: string | null;
  effectiveAt: string;
  fromAccount: { id: string; isDeleted: boolean };
  toAccount: { id: string; isDeleted: boolean };
}

interface Body {
  data: Item & Item[];
  meta: { totalItems: number };
  code?: string;
  errors?: Record<string, string[]>;
}

async function createUser(): Promise<TestUser> {
  const email = `trf-${randomUUID()}@example.test`;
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

function transfer(
  user: TestUser,
  fromAccountId: string,
  toAccountId: string,
  overrides: Record<string, unknown> = {},
  key: string = randomUUID(),
) {
  return call(
    user,
    'POST',
    '/transfers',
    { fromAccountId, toAccountId, amount: '25000', ...overrides },
    { 'Idempotency-Key': key },
  );
}

async function balances(user: TestUser, ...ids: string[]): Promise<string[]> {
  return Promise.all(
    ids.map(async (id) => (await call(user, 'GET', `/accounts/${id}`)).body.data.balance),
  );
}

async function rowCounts(user: TestUser) {
  const where = { userId: user.id };
  return {
    transfers: await testApp.prisma.transfer.count({ where }),
    ledger: await testApp.prisma.ledgerEntry.count({ where }),
    keys: await testApp.prisma.idempotencyKey.count({
      where: { ...where, operation: 'CREATE_TRANSFER' },
    }),
  };
}

/** Saldo = ledger dan invariant ledger untuk seluruh data pengguna (P-17). */
async function expectReconciled(userId: string): Promise<void> {
  const reconciliation = testApp.app.get(AccountsReconciliationService);
  expect(await reconciliation.reconcileBalances(testApp.prisma, { userId })).toEqual([]);
  expect(await reconciliation.findInvariantViolations(testApp.prisma, { userId })).toEqual([]);
}

describe('POST /transfers', () => {
  it('moves money with one debit and one credit of the same transfer', async () => {
    const user = await createUser();
    const [from, to] = [await openAccount(user), await openAccount(user, '0')];

    const response = await transfer(user, from, to.toUpperCase(), {
      occurredAt: '2026-03-01T10:00:00+07:00',
      note: 'Tabungan',
    });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      fromAccount: { id: from, isDeleted: false },
      toAccount: { id: to, isDeleted: false },
      amount: '25000.0000',
      currencyCode: 'IDR',
      note: 'Tabungan',
      occurredAt: '2026-03-01T03:00:00.000Z',
      reversal: null,
    });
    expect(await balances(user, from, to)).toEqual(['75000.0000', '25000.0000']);
    const entries = await testApp.prisma.ledgerEntry.findMany({
      where: { transferId: response.body.data.id },
      orderBy: { direction: 'asc' },
    });
    expect(entries.map((e) => [e.accountId, e.entryType, e.direction]).sort()).toEqual(
      [
        [from, 'TRANSFER_OUT', 'DEBIT'],
        [to, 'TRANSFER_IN', 'CREDIT'],
      ].sort(),
    );
    expect(entries.every((e) => e.effectiveAt.toISOString() === '2026-03-01T03:00:00.000Z')).toBe(
      true,
    );
    await expectReconciled(user.id);
  });

  it('rejects insufficient balance and leaves nothing behind', async () => {
    const user = await createUser();
    const [from, to] = [await openAccount(user), await openAccount(user, '0')];
    const before = await rowCounts(user);

    const response = await transfer(user, from, to, { amount: '100000.0001' });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('INSUFFICIENT_BALANCE');
    expect(await rowCounts(user)).toEqual(before);
    expect(await balances(user, from, to)).toEqual(['100000.0000', '0.0000']);
  });

  it('writes nothing when the credit side would exceed the maximum balance', async () => {
    const user = await createUser();
    const from = await openAccount(user);
    const full = await openAccount(user, '999999999999999.9999');
    const before = await rowCounts(user);

    const response = await transfer(user, from, full);

    expect(response.status).toBe(400);
    expect(await rowCounts(user)).toEqual(before);
    expect(await balances(user, from, full)).toEqual(['100000.0000', '999999999999999.9999']);
  });

  it('survives concurrent transfers in both directions without losing money', async () => {
    const user = await createUser();
    const [a, b] = [await openAccount(user), await openAccount(user)];

    const responses = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        transfer(user, i % 2 ? a : b, i % 2 ? b : a, { amount: '10000' }),
      ),
    );

    expect(responses.map((r) => r.status)).toEqual(Array(10).fill(201));
    expect(await balances(user, a, b)).toEqual(['100000.0000', '100000.0000']);
    await expectReconciled(user.id);
  });

  it('replays the same key once and rejects a different body', async () => {
    const user = await createUser();
    const [from, to] = [await openAccount(user), await openAccount(user, '0')];
    const key = randomUUID();

    const [first, second] = await Promise.all([
      transfer(user, from, to, {}, key),
      transfer(user, from, to, {}, key),
    ]);
    const changed = await transfer(user, from, to, { amount: '1' }, key);

    expect(second.body.data.id).toBe(first.body.data.id);
    expect(changed.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await balances(user, from, to)).toEqual(['75000.0000', '25000.0000']);
  });

  it.each([
    ['amount', '0'],
    ['occurredAt', '2999-01-01T00:00:00Z'],
    ['note', 'kopi ☕'],
    ['categoryId', randomUUID()],
  ])('rejects %s = %j with 400', async (field, value) => {
    const user = await createUser();
    const [from, to] = [await openAccount(user), await openAccount(user, '0')];

    const response = await transfer(user, from, to, { [field]: value });

    expect(response.status).toBe(400);
    expect(response.body.errors).toHaveProperty(field);
    expect((await rowCounts(user)).transfers).toBe(0);
  });

  it('rejects the same account on both sides, even in different letter case', async () => {
    const user = await createUser();
    const account = await openAccount(user);

    const response = await transfer(user, account, account.toUpperCase());

    expect(response.status).toBe(400);
    expect(response.body.errors).toHaveProperty('toAccountId');
  });

  it('answers 404 for another user’s account on either side', async () => {
    const [user, other] = [await createUser(), await createUser()];
    const mine = await openAccount(user);
    const theirs = await openAccount(other);

    expect((await transfer(user, mine, theirs)).status).toBe(404);
    expect((await transfer(user, theirs, mine)).status).toBe(404);
    expect(await balances(other, theirs)).toEqual(['100000.0000']);
    expect((await call(null, 'GET', '/transfers')).status).toBe(401);
  });

  it('rejects deleted accounts and mixed currencies', async () => {
    const user = await createUser();
    const from = await openAccount(user);
    const deleted = await openAccount(user, '0');
    await call(user, 'DELETE', `/accounts/${deleted}`);
    // API MVP hanya membuat rekening IDR; rekening lain dibuat langsung untuk menguji aturannya.
    const dollar = await testApp.prisma.account.create({
      data: { userId: user.id, name: 'USD', type: 'BANK', currencyCode: 'USD' },
    });

    expect((await transfer(user, from, deleted)).body.code).toBe('ACCOUNT_NOT_ACTIVE');
    expect((await transfer(user, deleted, from)).body.code).toBe('ACCOUNT_NOT_ACTIVE');
    expect((await transfer(user, from, dollar.id)).body.code).toBe('CURRENCY_MISMATCH');
    expect((await rowCounts(user)).transfers).toBe(0);
  });
});

describe('atomicity setelah penulisan sebagian', () => {
  it('rolls back the written debit when inserting the credit entry fails', async () => {
    const user = await createUser();
    const [from, to] = [await openAccount(user), await openAccount(user, '0')];
    const before = await rowCounts(user);
    // Trigger khusus pengguna ini: entry debit sudah tertulis saat entry credit digagalkan.
    await testApp.prisma.$executeRawUnsafe(`
      CREATE FUNCTION test_fail_transfer_in() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'forced failure'; END $$ LANGUAGE plpgsql`);
    await testApp.prisma.$executeRawUnsafe(`
      CREATE TRIGGER test_fail_transfer_in BEFORE INSERT ON ledger_entries FOR EACH ROW
      WHEN (NEW.user_id = '${user.id}' AND NEW.entry_type = 'TRANSFER_IN')
      EXECUTE FUNCTION test_fail_transfer_in()`);
    try {
      expect((await transfer(user, from, to)).status).toBe(500);
    } finally {
      await testApp.prisma.$executeRawUnsafe(
        'DROP TRIGGER test_fail_transfer_in ON ledger_entries',
      );
      await testApp.prisma.$executeRawUnsafe('DROP FUNCTION test_fail_transfer_in()');
    }

    expect(await rowCounts(user)).toEqual(before);
    expect(await balances(user, from, to)).toEqual(['100000.0000', '0.0000']);
  });
});

describe('GET /transfers', () => {
  it('pages the caller’s transfers ordered by occurredAt, keeping deleted account names', async () => {
    const user = await createUser();
    const [from, to] = [await openAccount(user), await openAccount(user, '0')];
    const { id } = (await transfer(user, from, to)).body.data;
    await transfer(user, from, to, {
      amount: '75000',
      occurredAt: '2026-03-01T10:00:00Z',
    });
    await call(user, 'DELETE', `/accounts/${from}`);

    const page = await call(user, 'GET', '/transfers?pageSize=1');
    const detail = await call(user, 'GET', `/transfers/${id}`);

    expect(page.body.meta.totalItems).toBe(2);
    expect(page.body.data.map((item) => item.id)).toEqual([id]);
    expect(detail.body.data.fromAccount).toMatchObject({ id: from, isDeleted: true });

    const stranger = await createUser();
    expect((await call(stranger, 'GET', '/transfers')).body.meta.totalItems).toBe(0);
    for (const path of [`/transfers/${id}`, '/transfers/bukan-uuid']) {
      expect((await call(stranger, 'GET', path)).status).toBe(404);
    }
  });
});

describe('tahun di luar rentang', () => {
  it.each(['0000-01-01T00:00:00Z', '0001-01-01T00:00:00+07:00'])(
    'rejects occurredAt %s with 400',
    async (occurredAt) => {
      const user = await createUser();
      const [from, to] = [await openAccount(user), await openAccount(user, '0')];

      const response = await transfer(user, from, to, { occurredAt });

      expect(response.status).toBe(400);
      expect(response.body.errors).toHaveProperty('occurredAt');
    },
  );

  it.each(['dateFrom=0001-01-01', 'dateFrom=0000-01-01'])(
    'rejects the transaction filter %s with 400',
    async (query) => {
      expect((await call(await createUser(), 'GET', `/transactions?${query}`)).status).toBe(400);
    },
  );
});
