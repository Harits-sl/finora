import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { ApiException } from '../../src/common/errors/api.exception.js';
import { PrismaService } from '../../src/database/prisma.service.js';
import { Prisma } from '../../src/generated/prisma/client.js';
import { AccountsPostingService } from '../../src/modules/accounts/accounts-posting.service.js';
import { AccountsReconciliationService } from '../../src/modules/accounts/accounts-reconciliation.service.js';
import { InvalidPostingRequestError } from '../../src/modules/accounts/posting-rules.js';
import type { PostingEntry } from '../../src/modules/accounts/posting.types.js';
import { testConfig } from '../support/test-config.js';

// Posting service Accounts (DEC-023, DEC-032, DEC-041, DEC-043, DEC-046 P-17/P-19, IB-21/IB-22)
// terhadap PostgreSQL nyata. Fixture sumber (transaksi, transfer, reversal) dibuat langsung lewat
// Prisma karena modul Transactions baru dibuat di tahap 3.4 sampai 3.6.

let prisma: PrismaService;
let posting: AccountsPostingService;
let reconciliation: AccountsReconciliationService;
let close: () => Promise<void>;
let userId: string;
let expenseCategoryId: string;
let incomeCategoryId: string;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule.register(testConfig())],
  }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  await app.init();
  prisma = app.get(PrismaService);
  posting = app.get(AccountsPostingService);
  reconciliation = app.get(AccountsReconciliationService);
  close = () => app.close();
  expenseCategoryId = (
    await prisma.category.findFirstOrThrow({ where: { systemKey: 'OTHER_EXPENSE' } })
  ).id;
  incomeCategoryId = (
    await prisma.category.findFirstOrThrow({ where: { systemKey: 'OTHER_INCOME' } })
  ).id;
});

afterAll(() => close());

beforeEach(async () => {
  userId = await createUser();
});

const money = (value: string | number) => new Prisma.Decimal(value);

async function createUser(): Promise<string> {
  const user = await prisma.user.create({
    data: {
      email: `post-${randomUUID()}@example.test`,
      displayName: 'Posting',
      passwordHash: 'hash',
    },
  });
  return user.id;
}

/** Rekening baru; saldo awal masuk lewat posting service seperti yang dilakukan tahap 3.2. */
async function openAccount(
  owner: string,
  opening: string | number = 0,
  currencyCode = 'IDR',
): Promise<string> {
  const account = await prisma.account.create({
    data: { userId: owner, name: 'Dompet', type: 'CASH', currencyCode },
  });
  if (money(opening).greaterThan(0)) {
    await prisma.$transaction((tx) =>
      posting.post(tx, {
        userId: owner,
        entries: [
          {
            accountId: account.id,
            entryType: 'OPENING_BALANCE',
            sourceType: 'ACCOUNT_OPENING',
            direction: 'CREDIT',
            amount: money(opening),
            currencyCode,
            effectiveAt: account.createdAt,
          },
        ],
      }),
    );
  }
  return account.id;
}

/** Membuat transaksi lalu mem-post-nya dalam satu database transaction, seperti modul Transactions kelak. */
async function recordTransaction(
  accountId: string,
  type: 'INCOME' | 'EXPENSE',
  amount: string | number,
  owner = userId,
): Promise<string> {
  const occurredAt = new Date();
  return prisma.$transaction(async (tx) => {
    const created = await tx.transaction.create({
      data: {
        userId: owner,
        accountId,
        categoryId: type === 'INCOME' ? incomeCategoryId : expenseCategoryId,
        type,
        amount: money(amount),
        currencyCode: 'IDR',
        occurredAt,
      },
    });
    await posting.post(tx, {
      userId: owner,
      entries: [
        {
          accountId,
          entryType: type,
          sourceType: 'TRANSACTION',
          direction: type === 'INCOME' ? 'CREDIT' : 'DEBIT',
          amount: money(amount),
          currencyCode: 'IDR',
          transactionId: created.id,
          effectiveAt: occurredAt,
        },
      ],
    });
    return created.id;
  });
}

async function recordTransfer(from: string, to: string, amount: string | number): Promise<string> {
  const occurredAt = new Date();
  return prisma.$transaction(async (tx) => {
    const created = await tx.transfer.create({
      data: {
        userId,
        fromAccountId: from,
        toAccountId: to,
        amount: money(amount),
        currencyCode: 'IDR',
        occurredAt,
      },
    });
    await posting.post(tx, {
      userId,
      entries: [
        {
          accountId: from,
          entryType: 'TRANSFER_OUT',
          sourceType: 'TRANSFER',
          direction: 'DEBIT',
          amount: money(amount),
          currencyCode: 'IDR',
          transferId: created.id,
          effectiveAt: occurredAt,
        },
        {
          accountId: to,
          entryType: 'TRANSFER_IN',
          sourceType: 'TRANSFER',
          direction: 'CREDIT',
          amount: money(amount),
          currencyCode: 'IDR',
          transferId: created.id,
          effectiveAt: occurredAt,
        },
      ],
    });
    return created.id;
  });
}

/** Reversal transaksi atau transfer: baris `reversals` lalu entry pembalik, seperti tahap 3.6. */
async function reverse(
  source: { transactionId: string } | { transferId: string },
): Promise<string> {
  return prisma.$transaction(async (tx) => {
    const reversal = await tx.reversal.create({
      data: { userId, reason: 'Salah input', ...source },
    });
    const originals = await tx.ledgerEntry.findMany({
      where:
        'transactionId' in source
          ? { transactionId: source.transactionId }
          : { transferId: source.transferId },
      orderBy: { id: 'asc' },
    });
    await posting.post(tx, {
      userId,
      entries: originals.map((original): PostingEntry => ({
        accountId: original.accountId,
        entryType: 'REVERSAL',
        sourceType: 'REVERSAL',
        direction: original.direction === 'DEBIT' ? 'CREDIT' : 'DEBIT',
        amount: original.amount,
        currencyCode: original.currencyCode,
        reversalId: reversal.id,
        effectiveAt: reversal.createdAt,
      })),
    });
    return reversal.id;
  });
}

async function balanceOf(accountId: string): Promise<string> {
  const account = await prisma.account.findUniqueOrThrow({ where: { id: accountId } });
  return account.balance.toFixed(4);
}

function ledgerCount(accountId: string): Promise<number> {
  return prisma.ledgerEntry.count({ where: { accountId } });
}

/** Invariant P-17: hasil kosong berarti ledger, sumber, dan saldo konsisten. */
async function expectConsistent(): Promise<void> {
  expect(await reconciliation.findInvariantViolations(prisma, { userId })).toEqual([]);
}

async function rejection(work: Promise<unknown>): Promise<unknown> {
  try {
    await work;
  } catch (error) {
    return error;
  }
  throw new Error('Expected the operation to be rejected');
}

/** Posting langsung tanpa entitas sumber, agar penolakan ownership berasal dari posting service. */
function postCreditTo(accountId: string): Promise<unknown> {
  return prisma.$transaction((tx) =>
    posting.post(tx, {
      userId,
      entries: [
        {
          accountId,
          entryType: 'OPENING_BALANCE',
          sourceType: 'ACCOUNT_OPENING',
          direction: 'CREDIT',
          amount: money(100),
          currencyCode: 'IDR',
          effectiveAt: new Date(),
        },
      ],
    }),
  );
}

function expectApiError(error: unknown, code: string): void {
  expect(error).toBeInstanceOf(ApiException);
  expect((error as ApiException).code).toBe(code);
}

describe('posting dasar', () => {
  it('opening balance mengkredit saldo dan menulis satu entry tanpa FK sumber (DEC-026)', async () => {
    const accountId = await openAccount(userId, '250000');

    expect(await balanceOf(accountId)).toBe('250000.0000');
    const entries = await prisma.ledgerEntry.findMany({ where: { accountId } });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      entryType: 'OPENING_BALANCE',
      sourceType: 'ACCOUNT_OPENING',
      direction: 'CREDIT',
      transactionId: null,
      transferId: null,
      reversalId: null,
    });
    await expectConsistent();
  });

  it('income menambah dan expense mengurangi saldo; entry memakai waktu efektif transaksi (DEC-041)', async () => {
    const accountId = await openAccount(userId, 100000);

    const incomeId = await recordTransaction(accountId, 'INCOME', '50000.5');
    const expenseId = await recordTransaction(accountId, 'EXPENSE', 20000);

    expect(await balanceOf(accountId)).toBe('130000.5000');
    const income = await prisma.transaction.findUniqueOrThrow({ where: { id: incomeId } });
    const entry = await prisma.ledgerEntry.findFirstOrThrow({ where: { transactionId: incomeId } });
    expect(entry.effectiveAt).toEqual(income.occurredAt);
    expect(entry).toMatchObject({ entryType: 'INCOME', direction: 'CREDIT' });
    const expense = await prisma.ledgerEntry.findFirstOrThrow({
      where: { transactionId: expenseId },
    });
    expect(expense).toMatchObject({ entryType: 'EXPENSE', direction: 'DEBIT' });
    await expectConsistent();
  });

  it('pengeluaran sebesar saldo diperbolehkan sehingga saldo tepat nol', async () => {
    const accountId = await openAccount(userId, 75000);

    await recordTransaction(accountId, 'EXPENSE', 75000);

    expect(await balanceOf(accountId)).toBe('0.0000');
    await expectConsistent();
  });

  it('mengembalikan saldo akhir setiap rekening yang tersentuh', async () => {
    const from = await openAccount(userId, 1000);
    const to = await openAccount(userId, 0);
    const occurredAt = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const transfer = await tx.transfer.create({
        data: {
          userId,
          fromAccountId: from,
          toAccountId: to,
          amount: money(400),
          currencyCode: 'IDR',
          occurredAt,
        },
      });
      return posting.post(tx, {
        userId,
        entries: [
          {
            accountId: from,
            entryType: 'TRANSFER_OUT',
            sourceType: 'TRANSFER',
            direction: 'DEBIT',
            amount: money(400),
            currencyCode: 'IDR',
            transferId: transfer.id,
            effectiveAt: occurredAt,
          },
          {
            accountId: to,
            entryType: 'TRANSFER_IN',
            sourceType: 'TRANSFER',
            direction: 'CREDIT',
            amount: money(400),
            currencyCode: 'IDR',
            transferId: transfer.id,
            effectiveAt: occurredAt,
          },
        ],
      });
    });

    expect(result.entries).toHaveLength(2);
    expect(result.balances.get(from)?.toFixed(4)).toBe('600.0000');
    expect(result.balances.get(to)?.toFixed(4)).toBe('400.0000');
  });
});

describe('penolakan: tidak ada yang tertulis', () => {
  it('expense melebihi saldo ditolak INSUFFICIENT_BALANCE dan seluruh transaction di-rollback', async () => {
    const accountId = await openAccount(userId, 1000);

    const error = await rejection(recordTransaction(accountId, 'EXPENSE', 1000.0001));

    expectApiError(error, 'INSUFFICIENT_BALANCE');
    expect(await balanceOf(accountId)).toBe('1000.0000');
    expect(await ledgerCount(accountId)).toBe(1);
    expect(await prisma.transaction.count({ where: { accountId } })).toBe(0);
    await expectConsistent();
  });

  it('rekening milik pengguna lain dan rekening yang tidak ada sama-sama NOT_FOUND', async () => {
    const otherUser = await createUser();
    const foreignAccount = await openAccount(otherUser, 5000);

    const foreign = await rejection(postCreditTo(foreignAccount));
    const missing = await rejection(postCreditTo(randomUUID()));

    expectApiError(foreign, 'NOT_FOUND');
    expectApiError(missing, 'NOT_FOUND');
    expect(await balanceOf(foreignAccount)).toBe('5000.0000');
    expect(await ledgerCount(foreignAccount)).toBe(1);
  });

  it('rekening soft-deleted menolak posting dengan ACCOUNT_NOT_ACTIVE (DEC-032, P-19)', async () => {
    const accountId = await openAccount(userId, 0);
    await prisma.account.update({ where: { id: accountId }, data: { deletedAt: new Date() } });

    const error = await rejection(recordTransaction(accountId, 'INCOME', 100));

    expectApiError(error, 'ACCOUNT_NOT_ACTIVE');
    expect(await ledgerCount(accountId)).toBe(0);
  });

  it('currency entry yang berbeda dari rekening ditolak CURRENCY_MISMATCH', async () => {
    const accountId = await openAccount(userId, 0, 'IDR');

    const error = await rejection(
      prisma.$transaction((tx) =>
        posting.post(tx, {
          userId,
          entries: [
            {
              accountId,
              entryType: 'OPENING_BALANCE',
              sourceType: 'ACCOUNT_OPENING',
              direction: 'CREDIT',
              amount: money(10),
              currencyCode: 'USD',
              effectiveAt: new Date(),
            },
          ],
        }),
      ),
    );

    expectApiError(error, 'CURRENCY_MISMATCH');
    expect(await ledgerCount(accountId)).toBe(0);
  });

  it('saldo yang melampaui NUMERIC(19,4) ditolak sebagai validation error (DEC-030)', async () => {
    const accountId = await openAccount(userId, 0);
    await prisma.$executeRaw`UPDATE accounts SET balance = 999999999999999.0000 WHERE id = ${accountId}::uuid`;

    const error = await rejection(recordTransaction(accountId, 'INCOME', 2));

    expectApiError(error, 'VALIDATION_ERROR');
    expect(await balanceOf(accountId)).toBe('999999999999999.0000');
  });

  it('batch kosong dan entry yang bentuknya tidak sah adalah kesalahan pemrograman', async () => {
    const accountId = await openAccount(userId, 0);

    await expect(
      prisma.$transaction((tx) => posting.post(tx, { userId, entries: [] })),
    ).rejects.toBeInstanceOf(InvalidPostingRequestError);
    await expect(
      prisma.$transaction((tx) =>
        posting.post(tx, {
          userId,
          entries: [
            {
              accountId,
              entryType: 'INCOME',
              sourceType: 'TRANSACTION',
              direction: 'DEBIT',
              amount: money(1),
              currencyCode: 'IDR',
              transactionId: randomUUID(),
              effectiveAt: new Date(),
            },
          ],
        }),
      ),
    ).rejects.toBeInstanceOf(InvalidPostingRequestError);
  });
});

describe('kecocokan dengan entitas sumber (DEC-043)', () => {
  async function postAgainstTransaction(
    tx: Prisma.TransactionClient,
    overrides: {
      accountId?: string;
      amount?: string;
      entryType?: 'INCOME' | 'EXPENSE';
      sourceAccountId: string;
    },
  ) {
    const occurredAt = new Date();
    const created = await tx.transaction.create({
      data: {
        userId,
        accountId: overrides.sourceAccountId,
        categoryId: incomeCategoryId,
        type: 'INCOME',
        amount: money(500),
        currencyCode: 'IDR',
        occurredAt,
      },
    });
    const entryType = overrides.entryType ?? 'INCOME';
    return posting.post(tx, {
      userId,
      entries: [
        {
          accountId: overrides.accountId ?? overrides.sourceAccountId,
          entryType,
          sourceType: 'TRANSACTION',
          direction: entryType === 'INCOME' ? 'CREDIT' : 'DEBIT',
          amount: money(overrides.amount ?? 500),
          currencyCode: 'IDR',
          transactionId: created.id,
          effectiveAt: occurredAt,
        },
      ],
    });
  }

  it('menolak nominal, rekening, jenis, dan sumber yang tidak cocok', async () => {
    const accountId = await openAccount(userId, 10000);
    const otherAccountId = await openAccount(userId, 10000);

    await expect(
      prisma.$transaction((tx) =>
        postAgainstTransaction(tx, { sourceAccountId: accountId, amount: '499' }),
      ),
    ).rejects.toThrow(/amount does not match/);
    await expect(
      prisma.$transaction((tx) =>
        postAgainstTransaction(tx, { sourceAccountId: accountId, accountId: otherAccountId }),
      ),
    ).rejects.toThrow(/accountId does not match/);
    await expect(
      prisma.$transaction((tx) =>
        postAgainstTransaction(tx, { sourceAccountId: accountId, entryType: 'EXPENSE' }),
      ),
    ).rejects.toThrow(/type does not match/);
    await expect(
      prisma.$transaction((tx) =>
        posting.post(tx, {
          userId,
          entries: [
            {
              accountId,
              entryType: 'INCOME',
              sourceType: 'TRANSACTION',
              direction: 'CREDIT',
              amount: money(1),
              currencyCode: 'IDR',
              transactionId: randomUUID(),
              effectiveAt: new Date(),
            },
          ],
        }),
      ),
    ).rejects.toThrow(/source does not exist/);

    expect(await balanceOf(accountId)).toBe('10000.0000');
    expect(await balanceOf(otherAccountId)).toBe('10000.0000');
    await expectConsistent();
  });

  it('menolak entry transfer yang tidak sesuai arah rekening sumber', async () => {
    const from = await openAccount(userId, 1000);
    const to = await openAccount(userId, 1000);
    const occurredAt = new Date();

    await expect(
      prisma.$transaction(async (tx) => {
        const transfer = await tx.transfer.create({
          data: {
            userId,
            fromAccountId: from,
            toAccountId: to,
            amount: money(100),
            currencyCode: 'IDR',
            occurredAt,
          },
        });
        // TRANSFER_OUT dicatat pada rekening tujuan: tidak cocok dengan transfers.from_account_id.
        return posting.post(tx, {
          userId,
          entries: [
            {
              accountId: to,
              entryType: 'TRANSFER_OUT',
              sourceType: 'TRANSFER',
              direction: 'DEBIT',
              amount: money(100),
              currencyCode: 'IDR',
              transferId: transfer.id,
              effectiveAt: occurredAt,
            },
          ],
        });
      }),
    ).rejects.toThrow(/accountId does not match/);
  });
});

describe('transfer sebagai batch atomik (DEC-023)', () => {
  it('memindahkan saldo: debit di asal, credit di tujuan, satu transfer dua entry', async () => {
    const from = await openAccount(userId, 5000);
    const to = await openAccount(userId, 100);

    const transferId = await recordTransfer(from, to, 1500);

    expect(await balanceOf(from)).toBe('3500.0000');
    expect(await balanceOf(to)).toBe('1600.0000');
    const entries = await prisma.ledgerEntry.findMany({
      where: { transferId },
    });
    expect(entries).toHaveLength(2);
    expect(entries.map((entry) => [entry.entryType, entry.direction, entry.accountId])).toEqual(
      expect.arrayContaining([
        ['TRANSFER_OUT', 'DEBIT', from],
        ['TRANSFER_IN', 'CREDIT', to],
      ]),
    );
    await expectConsistent();
  });

  it('saldo asal tidak cukup: tidak ada sisi yang tertulis', async () => {
    const from = await openAccount(userId, 100);
    const to = await openAccount(userId, 0);

    const error = await rejection(recordTransfer(from, to, 101));

    expectApiError(error, 'INSUFFICIENT_BALANCE');
    expect(await balanceOf(from)).toBe('100.0000');
    expect(await balanceOf(to)).toBe('0.0000');
    expect(await ledgerCount(to)).toBe(0);
    expect(await prisma.transfer.count({ where: { userId } })).toBe(0);
    await expectConsistent();
  });

  it('rekening tujuan soft-deleted menolak transfer masuk dan asal tidak berubah (DEC-032 aturan 4)', async () => {
    const from = await openAccount(userId, 1000);
    const to = await openAccount(userId, 0);
    await prisma.account.update({ where: { id: to }, data: { deletedAt: new Date() } });

    const error = await rejection(recordTransfer(from, to, 100));

    expectApiError(error, 'ACCOUNT_NOT_ACTIVE');
    expect(await balanceOf(from)).toBe('1000.0000');
    await expectConsistent();
  });

  it('transfer silang bersamaan A→B dan B→A tidak deadlock karena lock berurutan id', async () => {
    const a = await openAccount(userId, 10000);
    const b = await openAccount(userId, 10000);

    const results = await Promise.allSettled(
      Array.from({ length: 6 }, (_, index) =>
        index % 2 === 0 ? recordTransfer(a, b, 100) : recordTransfer(b, a, 100),
      ),
    );

    expect(results.map((result) => result.status)).toEqual(Array(6).fill('fulfilled'));
    expect(await balanceOf(a)).toBe('10000.0000');
    expect(await balanceOf(b)).toBe('10000.0000');
    await expectConsistent();
  });
});

describe('reversal (DEC-012, DEC-043)', () => {
  it('membalik transaksi: entry REVERSAL berlawanan arah efektif saat reversal dibuat', async () => {
    const accountId = await openAccount(userId, 1000);
    const transactionId = await recordTransaction(accountId, 'EXPENSE', 400);

    const reversalId = await reverse({ transactionId });

    expect(await balanceOf(accountId)).toBe('1000.0000');
    const entry = await prisma.ledgerEntry.findFirstOrThrow({ where: { reversalId } });
    const reversal = await prisma.reversal.findUniqueOrThrow({ where: { id: reversalId } });
    expect(entry).toMatchObject({
      entryType: 'REVERSAL',
      sourceType: 'REVERSAL',
      direction: 'CREDIT',
    });
    expect(entry.effectiveAt).toEqual(reversal.createdAt);
    await expectConsistent();
  });

  it('membalik transfer di kedua sisi dalam satu batch', async () => {
    const from = await openAccount(userId, 1000);
    const to = await openAccount(userId, 0);
    const transferId = await recordTransfer(from, to, 300);

    await reverse({ transferId });

    expect(await balanceOf(from)).toBe('1000.0000');
    expect(await balanceOf(to)).toBe('0.0000');
    await expectConsistent();
  });

  it('membalik income ditolak bila saldo sudah terpakai, dan tidak ada yang tertulis', async () => {
    const accountId = await openAccount(userId, 0);
    const incomeId = await recordTransaction(accountId, 'INCOME', 500);
    await recordTransaction(accountId, 'EXPENSE', 300);

    const error = await rejection(reverse({ transactionId: incomeId }));

    expectApiError(error, 'INSUFFICIENT_BALANCE');
    expect(await balanceOf(accountId)).toBe('200.0000');
    expect(await prisma.reversal.count({ where: { userId } })).toBe(0);
    await expectConsistent();
  });

  it('reversal pada rekening soft-deleted ditolak ACCOUNT_NOT_ACTIVE (P-19)', async () => {
    const accountId = await openAccount(userId, 0);
    const incomeId = await recordTransaction(accountId, 'INCOME', 500);
    await recordTransaction(accountId, 'EXPENSE', 500);
    await prisma.account.update({ where: { id: accountId }, data: { deletedAt: new Date() } });

    const error = await rejection(reverse({ transactionId: incomeId }));

    expectApiError(error, 'ACCOUNT_NOT_ACTIVE');
    expect(await prisma.reversal.count({ where: { userId } })).toBe(0);
  });

  it('menolak entry reversal yang tidak membalik entry asli', async () => {
    const accountId = await openAccount(userId, 1000);
    const transactionId = await recordTransaction(accountId, 'EXPENSE', 400);

    const attempt = (direction: 'DEBIT' | 'CREDIT', amount: string) =>
      prisma.$transaction(async (tx) => {
        const reversal = await tx.reversal.create({
          data: { userId, transactionId, reason: 'Tes' },
        });
        return posting.post(tx, {
          userId,
          entries: [
            {
              accountId,
              entryType: 'REVERSAL',
              sourceType: 'REVERSAL',
              direction,
              amount: money(amount),
              currencyCode: 'IDR',
              reversalId: reversal.id,
              effectiveAt: reversal.createdAt,
            },
          ],
        });
      });

    await expect(attempt('DEBIT', '400')).rejects.toThrow(/opposite direction/);
    await expect(attempt('CREDIT', '399')).rejects.toThrow(/opposite direction/);
    expect(await balanceOf(accountId)).toBe('600.0000');
    await expectConsistent();
  });
});

describe('concurrency saldo (DEC-011, IB-22)', () => {
  it('pengeluaran bersamaan tidak pernah membuat saldo negatif dan tepat tiga dari lima berhasil', async () => {
    const accountId = await openAccount(userId, 100);

    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => recordTransaction(accountId, 'EXPENSE', 30)),
    );

    const succeeded = results.filter((result) => result.status === 'fulfilled');
    const failed = results.filter(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    );
    expect(succeeded).toHaveLength(3);
    for (const result of failed) {
      expectApiError(result.reason, 'INSUFFICIENT_BALANCE');
    }
    expect(await balanceOf(accountId)).toBe('10.0000');
    expect(await prisma.transaction.count({ where: { accountId } })).toBe(3);
    await expectConsistent();
  });

  it('income dan expense bersamaan menghasilkan saldo yang sama dengan jumlah ledger', async () => {
    const accountId = await openAccount(userId, 1000);

    await Promise.all([
      ...Array.from({ length: 5 }, () => recordTransaction(accountId, 'INCOME', 100)),
      ...Array.from({ length: 5 }, () => recordTransaction(accountId, 'EXPENSE', 50)),
    ]);

    expect(await balanceOf(accountId)).toBe('1250.0000');
    await expectConsistent();
  });

  it('soft delete (saldo nol) dan posting bersamaan: tepat satu yang menang dan tidak ada saldo hilang', async () => {
    for (let round = 0; round < 5; round += 1) {
      const accountId = await openAccount(userId, 0);

      const [income, deletion] = await Promise.allSettled([
        recordTransaction(accountId, 'INCOME', 100),
        // Pola soft delete DEC-032: kunci baris, periksa saldo, lalu tandai terhapus.
        prisma.$transaction(async (tx) => {
          const [row] = await tx.$queryRaw<{ balance: string }[]>(
            Prisma.sql`SELECT balance::text AS balance FROM accounts WHERE id = ${accountId}::uuid FOR NO KEY UPDATE`,
          );
          if (!money(row?.balance ?? '0').isZero()) {
            throw new ApiException('ACCOUNT_BALANCE_NOT_ZERO');
          }
          await tx.account.update({ where: { id: accountId }, data: { deletedAt: new Date() } });
        }),
      ]);

      // Dua urutan sah: posting dulu (soft delete ditolak) atau soft delete dulu (posting ditolak).
      expect([income.status, deletion.status].sort()).toEqual(['fulfilled', 'rejected']);
      const account = await prisma.account.findUniqueOrThrow({ where: { id: accountId } });
      if (income.status === 'fulfilled') {
        expect(account.deletedAt).toBeNull();
        expect(account.balance.toFixed(4)).toBe('100.0000');
      } else {
        expect(account.deletedAt).not.toBeNull();
        expect(account.balance.toFixed(4)).toBe('0.0000');
      }
    }
    await expectConsistent();
  });
});

describe('rekonsiliasi dan invariant (P-17)', () => {
  it('mendeteksi saldo tersimpan yang menyimpang dari ledger', async () => {
    const accountId = await openAccount(userId, 1000);
    await prisma.$executeRaw`UPDATE accounts SET balance = balance + 1 WHERE id = ${accountId}::uuid`;

    const mismatches = await reconciliation.reconcileBalances(prisma, { userId });

    expect(mismatches).toHaveLength(1);
    expect(mismatches[0]?.accountId).toBe(accountId);
    expect(mismatches[0]?.storedBalance.toFixed(4)).toBe('1001.0000');
    expect(mismatches[0]?.ledgerBalance.toFixed(4)).toBe('1000.0000');
    expect(await reconciliation.findInvariantViolations(prisma, { userId })).toEqual([
      { invariant: 'ACCOUNT_BALANCE', id: accountId },
    ]);
  });

  it('mendeteksi transaksi tanpa entry ledger dan transfer yang tidak lengkap', async () => {
    const accountId = await openAccount(userId, 1000);
    const other = await openAccount(userId, 0);
    const transaction = await prisma.transaction.create({
      data: {
        userId,
        accountId,
        categoryId: expenseCategoryId,
        type: 'EXPENSE',
        amount: money(5),
        currencyCode: 'IDR',
        occurredAt: new Date(),
      },
    });
    const transfer = await prisma.transfer.create({
      data: {
        userId,
        fromAccountId: accountId,
        toAccountId: other,
        amount: money(5),
        currencyCode: 'IDR',
        occurredAt: new Date(),
      },
    });

    const violations = await reconciliation.findInvariantViolations(prisma, { userId });

    expect(violations).toEqual(
      expect.arrayContaining([
        { invariant: 'TRANSACTION_ENTRY', id: transaction.id },
        { invariant: 'TRANSFER_ENTRIES', id: transfer.id },
      ]),
    );
  });

  it('mendeteksi reversal tanpa entry pembalik', async () => {
    const accountId = await openAccount(userId, 1000);
    const transactionId = await recordTransaction(accountId, 'EXPENSE', 100);
    const reversal = await prisma.reversal.create({
      data: { userId, transactionId, reason: 'Tanpa entry' },
    });

    const violations = await reconciliation.findInvariantViolations(prisma, { userId });

    expect(violations).toEqual([{ invariant: 'REVERSAL_OF_TRANSACTION', id: reversal.id }]);
  });

  it('cakupan userId tidak melaporkan data pengguna lain', async () => {
    const otherUser = await createUser();
    const foreignAccount = await openAccount(otherUser, 100);
    await prisma.$executeRaw`UPDATE accounts SET balance = 0 WHERE id = ${foreignAccount}::uuid`;

    expect(await reconciliation.findInvariantViolations(prisma, { userId })).toEqual([]);
    expect(await reconciliation.reconcileBalances(prisma, { userId: otherUser })).toHaveLength(1);
  });
});
