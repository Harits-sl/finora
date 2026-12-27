import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Prisma } from '../../src/generated/prisma/client.js';
import { AccountsPostingService } from '../../src/modules/accounts/accounts-posting.service.js';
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

// Endpoint Accounts lewat HTTP nyata (api-endpoints.md, DEC-026, DEC-030, DEC-032, DEC-033, DEC-038,
// IB-26, IB-28) dengan PostgreSQL finora_test. Fixture transaksi dibuat lewat Prisma dan posting
// service karena modul Transactions baru dibuat di tahap 3.4.

const PASSWORD = 'kata sandi yang panjang';
const MAX_PAGE = Math.floor(Number.MAX_SAFE_INTEGER / 100);

let testApp: TestApp;
let posting: AccountsPostingService;
let reconciliation: AccountsReconciliationService;
let passwordHash: string;

beforeAll(async () => {
  testApp = await startTestApp(testConfig());
  posting = testApp.app.get(AccountsPostingService);
  reconciliation = testApp.app.get(AccountsReconciliationService);
  passwordHash = await hashPassword(PASSWORD);
});

afterAll(() => testApp.close());
beforeEach(() => resetRateLimits(testApp.app));
const track = checkInvariantsAfterEach(() => testApp);

interface TestUser {
  id: string;
  session: TestSession;
}

async function createUser(): Promise<TestUser> {
  const email = `acct-${randomUUID()}@example.test`;
  const user = await testApp.prisma.user.create({
    data: { email, displayName: 'Budi', passwordHash, emailVerifiedAt: new Date() },
  });
  track(user.id);
  return { id: user.id, session: await testApp.login(email, PASSWORD) };
}

/** Gabungan semua field respons yang dibaca test; tiap endpoint hanya mengisi sebagian. */
interface Item {
  id: string;
  name: string;
  type: string;
  currencyCode: string;
  balance: string;
  createdAt: string;
  entryType: string;
  sourceType: string;
  direction: string;
  amount: string;
  transactionId: string | null;
  transferId: string | null;
  reversalId: string | null;
  asOf: string | null;
}

interface Body {
  /** Objek tunggal atau daftar, tergantung endpoint (`Item & Item[]` agar keduanya terbaca bertipe). */
  data: Item & Item[];
  meta: { page: number; pageSize: number; totalItems: number; totalPages: number };
  code?: string;
  errors?: Record<string, string[]>;
}

async function call(
  user: TestUser | null,
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<{ status: number; body: Body }> {
  const response = await testApp.request(method, path, {
    session: user?.session,
    body,
    headers,
  });
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : {}) as Body };
}

function createAccount(
  user: TestUser,
  payload: Record<string, unknown> = {},
  key: string = randomUUID(),
) {
  return call(
    user,
    'POST',
    '/accounts',
    { name: 'Rekening Utama', type: 'BANK', ...payload },
    { 'Idempotency-Key': key },
  );
}

async function openAccountWith(user: TestUser, openingBalance: string): Promise<string> {
  const response = await createAccount(user, { openingBalance });
  expect(response.status).toBe(201);
  return response.body.data.id;
}

/** Transaksi (income atau expense) yang di-post lewat posting service pada waktu tertentu. */
async function postTransaction(
  user: TestUser,
  accountId: string,
  type: 'INCOME' | 'EXPENSE',
  amount: string,
  occurredAt: Date,
): Promise<void> {
  const category = await testApp.prisma.category.findFirstOrThrow({
    where: { systemKey: type === 'INCOME' ? 'OTHER_INCOME' : 'OTHER_EXPENSE' },
  });
  await testApp.prisma.$transaction(async (tx) => {
    const created = await tx.transaction.create({
      data: {
        userId: user.id,
        accountId,
        categoryId: category.id,
        type,
        amount: new Prisma.Decimal(amount),
        currencyCode: 'IDR',
        occurredAt,
      },
    });
    await posting.post(tx, {
      userId: user.id,
      entries: [
        {
          accountId,
          entryType: type,
          sourceType: 'TRANSACTION',
          direction: type === 'INCOME' ? 'CREDIT' : 'DEBIT',
          amount: new Prisma.Decimal(amount),
          currencyCode: 'IDR',
          transactionId: created.id,
          effectiveAt: occurredAt,
        },
      ],
    });
  });
}

async function expectConsistent(user: TestUser): Promise<void> {
  expect(await reconciliation.findInvariantViolations(testApp.prisma, { userId: user.id })).toEqual(
    [],
  );
}

describe('akses', () => {
  it('semua endpoint menolak request tanpa session', async () => {
    const id = randomUUID();
    for (const [method, path] of [
      ['GET', '/accounts'],
      ['POST', '/accounts'],
      ['GET', `/accounts/${id}`],
      ['PATCH', `/accounts/${id}`],
      ['DELETE', `/accounts/${id}`],
      ['GET', `/accounts/${id}/ledger-entries`],
      ['GET', `/accounts/${id}/balance`],
    ] as const) {
      const response = await call(null, method, path, method === 'GET' ? undefined : {});
      expect(response.status, `${method} ${path}`).toBe(401);
      expect(response.body.code).toBe('UNAUTHENTICATED');
    }
  });

  it('request tulis tanpa token CSRF ditolak 403', async () => {
    const user = await createUser();

    const response = await call(
      user,
      'POST',
      '/accounts',
      { name: 'X', type: 'CASH' },
      { 'Idempotency-Key': randomUUID(), 'x-csrf-token': 'salah' },
    );

    expect(response.status).toBe(403);
    expect(response.body.code).toBe('CSRF_INVALID');
  });
});

describe('POST /accounts (DEC-026, DEC-033)', () => {
  it('membuat rekening dengan opening balance: satu ledger entry dan saldo awal', async () => {
    const user = await createUser();

    const response = await createAccount(user, { openingBalance: '1250000.5' });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      name: 'Rekening Utama',
      type: 'BANK',
      currencyCode: 'IDR',
      balance: '1250000.5000',
    });
    expect(response.body.data.createdAt).toMatch(/Z$/);
    const entries = await testApp.prisma.ledgerEntry.findMany({
      where: { accountId: response.body.data.id },
    });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      entryType: 'OPENING_BALANCE',
      sourceType: 'ACCOUNT_OPENING',
      direction: 'CREDIT',
    });
    expect(entries[0]?.amount.toFixed(4)).toBe('1250000.5000');
    await expectConsistent(user);
  });

  it('tanpa openingBalance atau bernilai nol: saldo nol dan tidak ada ledger entry', async () => {
    const user = await createUser();

    const omitted = await createAccount(user, { name: ' Tunai ', type: 'CASH' });
    const zero = await createAccount(user, { openingBalance: '0' });

    for (const response of [omitted, zero]) {
      expect(response.status).toBe(201);
      expect(response.body.data.balance).toBe('0.0000');
      expect(
        await testApp.prisma.ledgerEntry.count({ where: { accountId: response.body.data.id } }),
      ).toBe(0);
    }
    expect(omitted.body.data.name).toBe('Tunai');
    await expectConsistent(user);
  });

  it('menolak input yang tidak sah tanpa membuat rekening', async () => {
    const user = await createUser();
    const cases: [string, Record<string, unknown>, string][] = [
      ['saldo awal negatif', { openingBalance: '-1' }, 'openingBalance'],
      ['saldo awal notasi eksponensial', { openingBalance: '1e5' }, 'openingBalance'],
      ['saldo awal lima desimal', { openingBalance: '1.00001' }, 'openingBalance'],
      ['saldo awal enam belas digit', { openingBalance: '1000000000000000' }, 'openingBalance'],
      ['saldo awal bertipe number', { openingBalance: 100 }, 'openingBalance'],
      ['nama kosong', { name: '   ' }, 'name'],
      ['nama terlalu panjang', { name: 'x'.repeat(101) }, 'name'],
      ['type tidak dikenal', { type: 'CRYPTO' }, 'type'],
      ['currency selain IDR', { currencyCode: 'USD' }, 'currencyCode'],
      ['balance dikirim langsung', { balance: '5000' }, 'balance'],
      ['userId dikirim', { userId: randomUUID() }, 'userId'],
    ];

    for (const [label, payload, field] of cases) {
      const response = await createAccount(user, payload);
      expect(response.status, label).toBe(400);
      expect(response.body.code, label).toBe('VALIDATION_ERROR');
      expect(Object.keys(response.body.errors ?? {}), label).toContain(field);
    }
    expect(await testApp.prisma.account.count({ where: { userId: user.id } })).toBe(0);
  });

  it('Idempotency-Key wajib dan harus berformat benar', async () => {
    const user = await createUser();

    const missing = await call(user, 'POST', '/accounts', { name: 'X', type: 'CASH' });
    const spaced = await call(
      user,
      'POST',
      '/accounts',
      { name: 'X', type: 'CASH' },
      {
        'Idempotency-Key': 'ada spasi',
      },
    );

    for (const response of [missing, spaced]) {
      expect(response.status).toBe(400);
      expect(Object.keys(response.body.errors ?? {})).toContain('Idempotency-Key');
    }
  });

  it('retry dengan key dan payload sama me-replay respons pertama tanpa rekening ganda', async () => {
    const user = await createUser();
    const key = randomUUID();

    const first = await createAccount(user, { openingBalance: '500' }, key);
    const retry = await createAccount(user, { openingBalance: '500' }, key);

    expect(retry.status).toBe(201);
    expect(retry.body).toEqual(first.body);
    expect(await testApp.prisma.account.count({ where: { userId: user.id } })).toBe(1);
    expect(await testApp.prisma.ledgerEntry.count({ where: { userId: user.id } })).toBe(1);
  });

  it('key sama dengan payload berbeda: 409 IDEMPOTENCY_KEY_REUSED', async () => {
    const user = await createUser();
    const key = randomUUID();
    await createAccount(user, { openingBalance: '500' }, key);

    const conflict = await createAccount(user, { openingBalance: '501' }, key);

    expect(conflict.status).toBe(409);
    expect(conflict.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await testApp.prisma.account.count({ where: { userId: user.id } })).toBe(1);
  });

  it('request bersamaan dengan key yang sama hanya membuat satu rekening', async () => {
    const user = await createUser();
    const key = randomUUID();

    const responses = await Promise.all(
      Array.from({ length: 5 }, () => createAccount(user, { openingBalance: '700' }, key)),
    );

    expect(responses.map((response) => response.status)).toEqual(Array(5).fill(201));
    expect(new Set(responses.map((response) => response.body.data.id)).size).toBe(1);
    expect(await testApp.prisma.account.count({ where: { userId: user.id } })).toBe(1);
    expect(await testApp.prisma.ledgerEntry.count({ where: { userId: user.id } })).toBe(1);
    await expectConsistent(user);
  });

  it('key yang sama milik pengguna lain tidak saling memengaruhi', async () => {
    const [alice, bob] = [await createUser(), await createUser()];
    const key = randomUUID();

    const a = await createAccount(alice, { openingBalance: '100' }, key);
    const b = await createAccount(bob, { openingBalance: '200' }, key);

    expect(a.body.data.id).not.toBe(b.body.data.id);
    expect(b.body.data.balance).toBe('200.0000');
  });
});

describe('GET /accounts (IB-26, DEC-029)', () => {
  it('hanya rekening aktif milik pengguna, terbaru lebih dulu, dengan meta pagination', async () => {
    const [alice, bob] = [await createUser(), await createUser()];
    const first = await openAccountWith(alice, '10');
    const second = await openAccountWith(alice, '20');
    const third = await openAccountWith(alice, '30');
    await openAccountWith(bob, '999');
    const empty = await createAccount(alice, { name: 'Dihapus' });
    expect((await call(alice, 'DELETE', `/accounts/${empty.body.data.id}`)).status).toBe(204);

    const page1 = await call(alice, 'GET', '/accounts?page=1&pageSize=2');
    const page2 = await call(alice, 'GET', '/accounts?page=2&pageSize=2');

    expect(page1.status).toBe(200);
    expect(page1.body.data.map((item: { id: string }) => item.id)).toEqual([third, second]);
    expect(page1.body.meta).toEqual({
      page: 1,
      pageSize: 2,
      totalItems: 3,
      totalPages: 2,
      totals: [{ currencyCode: 'IDR', balance: '60.0000' }],
    });
    expect(page2.body.data.map((item: { id: string }) => item.id)).toEqual([first]);
  });

  it('default pageSize 25 dan daftar kosong untuk pengguna baru', async () => {
    const user = await createUser();

    const response = await call(user, 'GET', '/accounts');

    expect(response.body).toEqual({
      data: [],
      meta: { page: 1, pageSize: 25, totalItems: 0, totalPages: 0, totals: [] },
    });
  });

  it('menolak page dan pageSize di luar batas', async () => {
    const user = await createUser();

    for (const query of ['page=0', 'pageSize=0', 'pageSize=101', 'page=abc', 'pageSize=1.5']) {
      const response = await call(user, 'GET', `/accounts?${query}`);
      expect(response.status, query).toBe(400);
      expect(response.body.code, query).toBe('VALIDATION_ERROR');
    }
  });
});

describe('GET /accounts/{id}: ownership dan rekening terhapus', () => {
  it('rekening orang lain, ID yang tidak ada, dan ID bukan UUID sama-sama 404', async () => {
    const [alice, bob] = [await createUser(), await createUser()];
    const aliceAccount = await openAccountWith(alice, '100');

    const own = await call(alice, 'GET', `/accounts/${aliceAccount}`);
    const foreign = await call(bob, 'GET', `/accounts/${aliceAccount}`);
    const missing = await call(bob, 'GET', `/accounts/${randomUUID()}`);
    const garbage = await call(bob, 'GET', '/accounts/bukan-uuid');

    expect(own.status).toBe(200);
    expect(own.body.data.balance).toBe('100.0000');
    for (const response of [foreign, missing, garbage]) {
      expect(response.status).toBe(404);
      expect(response.body.code).toBe('NOT_FOUND');
    }
  });

  it('isolasi kepemilikan berlaku di setiap endpoint rekening', async () => {
    const [alice, bob] = [await createUser(), await createUser()];
    const id = await openAccountWith(alice, '100');

    for (const [method, path, body] of [
      ['PATCH', `/accounts/${id}`, { name: 'Dicuri' }],
      ['DELETE', `/accounts/${id}`, undefined],
      ['GET', `/accounts/${id}/ledger-entries`, undefined],
      ['GET', `/accounts/${id}/balance`, undefined],
    ] as const) {
      const response = await call(bob, method, path, body);
      expect(response.status, `${method} ${path}`).toBe(404);
    }
    const intact = await call(alice, 'GET', `/accounts/${id}`);
    expect(intact.body.data.name).toBe('Rekening Utama');
  });
});

describe('PATCH /accounts/{id} (DEC-038)', () => {
  it('mengubah nama dan type tanpa memengaruhi saldo maupun ledger', async () => {
    const user = await createUser();
    const id = await openAccountWith(user, '5000');

    const response = await call(user, 'PATCH', `/accounts/${id}`, {
      name: '  Dompet Digital ',
      type: 'E_WALLET',
    });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id,
      name: 'Dompet Digital',
      type: 'E_WALLET',
      balance: '5000.0000',
    });
    expect(await testApp.prisma.ledgerEntry.count({ where: { accountId: id } })).toBe(1);
    await expectConsistent(user);
  });

  it('mengubah sebagian field saja dan body kosong mengembalikan data apa adanya', async () => {
    const user = await createUser();
    const id = await openAccountWith(user, '5000');

    const nameOnly = await call(user, 'PATCH', `/accounts/${id}`, { name: 'Baru' });
    const empty = await call(user, 'PATCH', `/accounts/${id}`, {});

    expect(nameOnly.body.data).toMatchObject({ name: 'Baru', type: 'BANK' });
    expect(empty.status).toBe(200);
    expect(empty.body.data).toMatchObject({ name: 'Baru', type: 'BANK' });
  });

  it('menolak balance, currencyCode, nama kosong, dan type tidak dikenal', async () => {
    const user = await createUser();
    const id = await openAccountWith(user, '5000');

    for (const [payload, field] of [
      [{ balance: '0' }, 'balance'],
      [{ currencyCode: 'USD' }, 'currencyCode'],
      [{ openingBalance: '1' }, 'openingBalance'],
      [{ name: '  ' }, 'name'],
      [{ type: 'CRYPTO' }, 'type'],
    ] as const) {
      const response = await call(user, 'PATCH', `/accounts/${id}`, payload);
      expect(response.status, field).toBe(400);
      expect(Object.keys(response.body.errors ?? {}), field).toContain(field);
    }
    const intact = await call(user, 'GET', `/accounts/${id}`);
    expect(intact.body.data).toMatchObject({
      name: 'Rekening Utama',
      balance: '5000.0000',
      currencyCode: 'IDR',
    });
  });
});

describe('DELETE /accounts/{id} (DEC-032)', () => {
  it('saldo nol: soft delete, ledger tetap ada, dan rekening tidak lagi dapat diakses atau dipakai', async () => {
    const user = await createUser();
    const id = await openAccountWith(user, '1000');
    await postTransaction(user, id, 'EXPENSE', '1000', new Date());

    const deleted = await call(user, 'DELETE', `/accounts/${id}`);

    expect(deleted.status).toBe(204);
    const row = await testApp.prisma.account.findUniqueOrThrow({ where: { id } });
    expect(row.deletedAt).not.toBeNull();
    expect(await testApp.prisma.ledgerEntry.count({ where: { accountId: id } })).toBe(2);
    for (const path of ['', '/balance', '/ledger-entries']) {
      expect((await call(user, 'GET', `/accounts/${id}${path}`)).status, path).toBe(404);
    }
    expect((await call(user, 'DELETE', `/accounts/${id}`)).status).toBe(404);
    expect((await call(user, 'PATCH', `/accounts/${id}`, { name: 'Lagi' })).status).toBe(404);
    const list = await call(user, 'GET', '/accounts');
    expect(list.body.data).toEqual([]);
    await expect(postTransaction(user, id, 'INCOME', '5', new Date())).rejects.toMatchObject({
      code: 'ACCOUNT_NOT_ACTIVE',
    });
    // Rekonsiliasi tetap memperhitungkan ledger rekening terhapus (DEC-032).
    await expectConsistent(user);
  });

  it('rekening tanpa ledger sama sekali boleh dihapus', async () => {
    const user = await createUser();
    const created = await createAccount(user);

    expect((await call(user, 'DELETE', `/accounts/${created.body.data.id}`)).status).toBe(204);
  });

  it('saldo positif ditolak 422 ACCOUNT_BALANCE_NOT_ZERO dan rekening tetap aktif', async () => {
    const user = await createUser();
    const id = await openAccountWith(user, '0.0001');

    const response = await call(user, 'DELETE', `/accounts/${id}`);

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('ACCOUNT_BALANCE_NOT_ZERO');
    expect((await call(user, 'GET', `/accounts/${id}`)).status).toBe(200);
  });

  it('soft delete dan posting bersamaan: tepat satu yang menang dan tidak ada saldo hilang', async () => {
    const user = await createUser();
    for (let round = 0; round < 4; round += 1) {
      const created = await createAccount(user);
      const id = created.body.data.id;

      const [deletion, income] = await Promise.allSettled([
        call(user, 'DELETE', `/accounts/${id}`),
        postTransaction(user, id, 'INCOME', '100', new Date()),
      ]);

      const row = await testApp.prisma.account.findUniqueOrThrow({ where: { id } });
      const deletedWon = deletion.status === 'fulfilled' && deletion.value.status === 204;
      if (deletedWon) {
        expect(income.status).toBe('rejected');
        expect(row.deletedAt).not.toBeNull();
        expect(row.balance.toFixed(4)).toBe('0.0000');
      } else {
        expect(income.status).toBe('fulfilled');
        expect(row.deletedAt).toBeNull();
        expect(row.balance.toFixed(4)).toBe('100.0000');
        expect(deletion.status === 'fulfilled' && deletion.value.body.code).toBe(
          'ACCOUNT_BALANCE_NOT_ZERO',
        );
      }
    }
    await expectConsistent(user);
  });
});

describe('GET /accounts/{id}/ledger-entries (DEC-029, DEC-043)', () => {
  it('menampilkan riwayat terbaru lebih dulu dengan sumber yang eksplisit dan dipaginasi', async () => {
    const user = await createUser();
    const id = await openAccountWith(user, '1000');
    const now = Date.now();
    await postTransaction(user, id, 'INCOME', '200', new Date(now - 2000));
    await postTransaction(user, id, 'EXPENSE', '50', new Date(now - 1000));

    const all = await call(user, 'GET', `/accounts/${id}/ledger-entries`);
    const paged = await call(user, 'GET', `/accounts/${id}/ledger-entries?page=2&pageSize=2`);

    expect(all.status).toBe(200);
    expect(all.body.meta).toEqual({ page: 1, pageSize: 25, totalItems: 3, totalPages: 1 });
    const types = all.body.data.map((entry: { entryType: string }) => entry.entryType);
    // Opening balance efektif saat rekening dibuat (setelah dua transaksi mundur tadi).
    expect(types).toEqual(['OPENING_BALANCE', 'EXPENSE', 'INCOME']);
    const opening = all.body.data[0];
    expect(opening).toMatchObject({
      sourceType: 'ACCOUNT_OPENING',
      direction: 'CREDIT',
      amount: '1000.0000',
      currencyCode: 'IDR',
      transactionId: null,
      transferId: null,
      reversalId: null,
    });
    expect(all.body.data[1]).toMatchObject({ sourceType: 'TRANSACTION', direction: 'DEBIT' });
    expect(all.body.data[1]?.transactionId).toEqual(expect.any(String));
    expect(paged.body.data).toHaveLength(1);
    expect(paged.body.meta.totalPages).toBe(2);
  });
});

describe('GET /accounts/{id}/balance (IB-28, DEC-041)', () => {
  it('tanpa asOf mengembalikan saldo saat ini bertipe CURRENT', async () => {
    const user = await createUser();
    const id = await openAccountWith(user, '750.25');

    const response = await call(user, 'GET', `/accounts/${id}/balance`);

    expect(response.body.data).toEqual({
      type: 'CURRENT',
      currencyCode: 'IDR',
      asOf: null,
      balance: '750.2500',
    });
  });

  it('dengan asOf menghitung saldo historis dari ledger, boleh negatif akibat transaksi mundur', async () => {
    const user = await createUser();
    const id = await openAccountWith(user, '1000');
    const created = (await call(user, 'GET', `/accounts/${id}`)).body.data.createdAt;
    const base = new Date(created).getTime();
    await postTransaction(user, id, 'EXPENSE', '300', new Date(base - 3600_000));
    await postTransaction(user, id, 'INCOME', '50', new Date(base - 1800_000));

    const beforeEverything = await call(
      user,
      'GET',
      `/accounts/${id}/balance?asOf=${encodeURIComponent(new Date(base - 7200_000).toISOString())}`,
    );
    const afterExpense = await call(
      user,
      'GET',
      `/accounts/${id}/balance?asOf=${encodeURIComponent(new Date(base - 3000_000).toISOString())}`,
    );
    const afterAll = await call(
      user,
      'GET',
      `/accounts/${id}/balance?asOf=${encodeURIComponent(new Date(base + 1000).toISOString())}`,
    );

    expect(beforeEverything.body.data).toMatchObject({ type: 'HISTORICAL', balance: '0.0000' });
    // Pengeluaran mundur sebelum saldo awal: saldo historis negatif (DEC-041).
    expect(afterExpense.body.data.balance).toBe('-300.0000');
    expect(afterAll.body.data.balance).toBe('750.0000');
    expect((await call(user, 'GET', `/accounts/${id}/balance`)).body.data.balance).toBe('750.0000');
  });

  it('asOf dinormalisasi ke UTC dan offset zona waktu dihormati', async () => {
    const user = await createUser();
    const id = await openAccountWith(user, '100');

    const response = await call(
      user,
      'GET',
      `/accounts/${id}/balance?asOf=${encodeURIComponent('2099-01-01T07:00:00+07:00')}`,
    );

    expect(response.body.data).toMatchObject({
      type: 'HISTORICAL',
      asOf: '2099-01-01T00:00:00.000Z',
      balance: '100.0000',
    });
  });

  it('menolak asOf yang bukan instant ISO 8601 dengan offset', async () => {
    const user = await createUser();
    const id = await openAccountWith(user, '100');

    for (const asOf of ['abc', '2026-12-01', '2026-12-01T00:00:00', '2026-13-45T00:00:00Z']) {
      const response = await call(
        user,
        'GET',
        `/accounts/${id}/balance?asOf=${encodeURIComponent(asOf)}`,
      );
      expect(response.status, asOf).toBe(400);
      expect(Object.keys(response.body.errors ?? {}), asOf).toContain('asOf');
    }
  });
});

describe('input yang tidak boleh berakhir sebagai 500', () => {
  it.each([{ name: null }, { type: null }])('PATCH menolak %o dengan 400', async (payload) => {
    const user = await createUser();
    const id = await openAccountWith(user, '0');

    const response = await call(user, 'PATCH', `/accounts/${id}`, payload);

    expect(response.status).toBe(400);
    expect(response.body.errors).toHaveProperty(Object.keys(payload));
  });

  it('menolak page di luar rentang aman pada daftar rekening dan ledger', async () => {
    const user = await createUser();
    const id = await openAccountWith(user, '0');

    for (const path of ['/accounts', `/accounts/${id}/ledger-entries`]) {
      const response = await call(user, 'GET', `${path}?page=1e20`);
      expect(response.status).toBe(400);
      expect(response.body.errors).toHaveProperty('page');
    }
  });

  it('menerima page terbesar yang diizinkan sebagai halaman kosong', async () => {
    const user = await createUser();

    const response = await call(user, 'GET', `/accounts?page=${MAX_PAGE}&pageSize=100`);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
  });

  it('menolak karakter kontrol pada name saat create dan update', async () => {
    const user = await createUser();
    const id = await openAccountWith(user, '0');

    for (const response of [
      await createAccount(user, { name: 'a\u0000b' }),
      await call(user, 'PATCH', `/accounts/${id}`, { name: 'a\u0000b' }),
    ]) {
      expect(response.status).toBe(400);
      expect(response.body.errors).toHaveProperty('name');
    }
  });

  it('menolak karakter kontrol pada displayName saat registrasi', async () => {
    const response = await call(null, 'POST', '/auth/register', {
      email: `acct-${randomUUID()}@example.test`,
      password: PASSWORD,
      displayName: 'a\u0000b',
    });

    expect(response.status).toBe(400);
    expect(response.body.errors).toHaveProperty('displayName');
  });

  it('menolak karakter kontrol pada email login, bukan 500', async () => {
    const response = await call(null, 'POST', '/auth/login', { email: 'a\u0000b', password: 'x' });

    expect(response.status).toBe(400);
    expect(response.body.errors).toHaveProperty('email');
  });

  it.each(['a\tb', 'a\nb', 'a\u2028b', 'a\u2029b'])('menolak name %j', async (name) => {
    const response = await createAccount(await createUser(), { name });

    expect(response.status).toBe(400);
    expect(response.body.errors).toHaveProperty('name');
  });

  it('tidak menyebut karakter kontrol saat name bernilai null', async () => {
    const user = await createUser();
    const id = await openAccountWith(user, '0');

    const response = await call(user, 'PATCH', `/accounts/${id}`, { name: null });

    expect(response.body.errors?.name?.join()).not.toContain('control');
  });
});

describe('GET /accounts: meta.totals', () => {
  it('sums every active account of the caller, across all pages', async () => {
    const user = await createUser();
    const other = await createUser();
    const open = async (owner: TestUser, openingBalance: string) => {
      const response = await testApp.request('POST', '/accounts', {
        session: owner.session,
        body: { name: 'Rekening', type: 'BANK', openingBalance },
        headers: { 'Idempotency-Key': randomUUID() },
      });
      return ((await response.json()) as { data: { id: string } }).data.id;
    };
    const totals = async () => {
      const response = await testApp.request('GET', '/accounts?pageSize=1', {
        session: user.session,
      });
      return ((await response.json()) as { meta: { totals: unknown } }).meta.totals;
    };
    expect(await totals()).toEqual([]);

    await open(user, '100000.5');
    await open(user, '0.0001');
    await open(other, '999');
    const deleted = await open(user, '0');
    await testApp.request('DELETE', `/accounts/${deleted}`, { session: user.session });

    expect(await totals()).toEqual([{ currencyCode: 'IDR', balance: '100000.5001' }]);
  });
});
