import { Injectable } from '@nestjs/common';
import { ApiException } from '../../common/errors/api.exception.js';
import { Prisma } from '../../generated/prisma/client.js';
import { MAX_AMOUNT, InvalidPostingRequestError, assertEntryShape } from './posting-rules.js';
import type { PostedEntry, PostingEntry, PostingRequest, PostingResult } from './posting.types.js';

interface LockedAccountRow {
  id: string;
  user_id: string;
  currency_code: string;
  balance: string;
  deleted_at: Date | null;
}

interface LockedAccount {
  readonly id: string;
  readonly userId: string;
  readonly currencyCode: string;
  readonly balance: Prisma.Decimal;
  readonly deletedAt: Date | null;
}

const ZERO = new Prisma.Decimal(0);

/**
 * Satu-satunya jalur penulisan `ledger_entries` dan `accounts.balance` (DEC-023, IB-21, IB-22).
 *
 * - Database transaction dikendalikan pemanggil; service ini tidak membuka transaction sendiri.
 * - Seluruh rekening yang terlibat dikunci `SELECT ... FOR UPDATE` dalam urutan `id`, sehingga
 *   pemeriksaan rekening aktif, currency, dan saldo aman terhadap posting dan soft delete bersamaan.
 * - Satu panggilan adalah satu batch atomik: bila satu entry ditolak, tidak ada yang tertulis
 *   (pemanggil me-rollback transaction-nya).
 */
@Injectable()
export class AccountsPostingService {
  async post(tx: Prisma.TransactionClient, request: PostingRequest): Promise<PostingResult> {
    if (request.entries.length === 0) {
      throw new InvalidPostingRequestError('entries must not be empty');
    }
    request.entries.forEach((entry, index) => assertEntryShape(entry, index));

    const accounts = await this.lockAccounts(tx, request);
    this.assertAccountsUsable(request, accounts);
    for (const entry of request.entries) {
      await this.assertMatchesSource(tx, request.userId, entry);
    }
    const balances = this.computeBalances(request, accounts);

    const posted: PostedEntry[] = [];
    for (const entry of request.entries) {
      const row = await tx.ledgerEntry.create({
        data: {
          userId: request.userId,
          accountId: entry.accountId,
          entryType: entry.entryType,
          sourceType: entry.sourceType,
          direction: entry.direction,
          amount: entry.amount,
          currencyCode: entry.currencyCode,
          transactionId: entry.transactionId ?? null,
          transferId: entry.transferId ?? null,
          reversalId: entry.reversalId ?? null,
          effectiveAt: entry.effectiveAt,
        },
        select: { id: true },
      });
      posted.push({
        id: row.id,
        accountId: entry.accountId,
        direction: entry.direction,
        amount: entry.amount,
      });
    }
    for (const [accountId, balance] of [...balances].sort(([a], [b]) => (a < b ? -1 : 1))) {
      await tx.account.update({ where: { id: accountId }, data: { balance } });
    }
    return { entries: posted, balances };
  }

  /** Kunci dalam urutan `id` yang konsisten untuk mengurangi risiko deadlock (DEC-023 aturan 7). */
  private async lockAccounts(
    tx: Prisma.TransactionClient,
    request: PostingRequest,
  ): Promise<Map<string, LockedAccount>> {
    const ids = [...new Set(request.entries.map((entry) => entry.accountId))].sort();
    const rows = await tx.$queryRaw<LockedAccountRow[]>(Prisma.sql`
      SELECT id::text AS id, user_id::text AS user_id, currency_code, balance::text AS balance, deleted_at
      FROM accounts
      WHERE id = ANY(${ids}::uuid[])
      ORDER BY id
      FOR NO KEY UPDATE
    `);
    return new Map(
      rows.map((row) => [
        row.id,
        {
          id: row.id,
          userId: row.user_id,
          currencyCode: row.currency_code,
          balance: new Prisma.Decimal(row.balance),
          deletedAt: row.deleted_at,
        },
      ]),
    );
  }

  private assertAccountsUsable(
    request: PostingRequest,
    accounts: ReadonlyMap<string, LockedAccount>,
  ): void {
    for (const entry of request.entries) {
      const account = accounts.get(entry.accountId);
      // Rekening milik pengguna lain tidak boleh dibedakan dari rekening yang tidak ada.
      if (!account || account.userId !== request.userId) {
        throw new ApiException('NOT_FOUND', 'Account not found');
      }
      if (account.deletedAt !== null) {
        throw new ApiException('ACCOUNT_NOT_ACTIVE', 'Account is not active');
      }
      if (account.currencyCode !== entry.currencyCode) {
        throw new ApiException('CURRENCY_MISMATCH', 'Currency does not match the account');
      }
    }
  }

  /** Saldo akhir per rekening setelah seluruh entry batch; menolak saldo negatif (DEC-011, DEC-041). */
  private computeBalances(
    request: PostingRequest,
    accounts: ReadonlyMap<string, LockedAccount>,
  ): Map<string, Prisma.Decimal> {
    const balances = new Map<string, Prisma.Decimal>();
    for (const entry of request.entries) {
      const current =
        balances.get(entry.accountId) ?? accounts.get(entry.accountId)?.balance ?? ZERO;
      balances.set(
        entry.accountId,
        entry.direction === 'CREDIT' ? current.plus(entry.amount) : current.minus(entry.amount),
      );
    }
    for (const balance of balances.values()) {
      if (balance.isNegative()) {
        throw new ApiException('INSUFFICIENT_BALANCE', 'Account balance is insufficient');
      }
      if (balance.greaterThan(MAX_AMOUNT)) {
        throw new ApiException('VALIDATION_ERROR', 'Request validation failed', {
          amount: ['Amount would exceed the maximum account balance'],
        });
      }
    }
    return balances;
  }

  /**
   * Memvalidasi hal yang tidak dapat diperiksa CHECK constraint (DEC-043): entry harus cocok dengan
   * entitas sumbernya. Ketidakcocokan adalah kesalahan pemrograman modul pemanggil.
   */
  private async assertMatchesSource(
    tx: Prisma.TransactionClient,
    userId: string,
    entry: PostingEntry,
  ): Promise<void> {
    switch (entry.sourceType) {
      case 'ACCOUNT_OPENING':
        return;
      case 'TRANSACTION':
        return this.assertMatchesTransaction(tx, userId, entry);
      case 'TRANSFER':
        return this.assertMatchesTransfer(tx, userId, entry);
      case 'REVERSAL':
        return this.assertMatchesReversal(tx, userId, entry);
    }
  }

  private async assertMatchesTransaction(
    tx: Prisma.TransactionClient,
    userId: string,
    entry: PostingEntry,
  ): Promise<void> {
    const source = await tx.transaction.findFirst({
      where: { id: entry.transactionId, userId },
    });
    if (!source) {
      throw new InvalidPostingRequestError('transaction source does not exist for this user');
    }
    this.expectSame('transaction', {
      type: [source.type, entry.entryType],
      accountId: [source.accountId, entry.accountId],
      amount: [source.amount, entry.amount],
      currencyCode: [source.currencyCode, entry.currencyCode],
      effectiveAt: [source.occurredAt, entry.effectiveAt],
    });
  }

  private async assertMatchesTransfer(
    tx: Prisma.TransactionClient,
    userId: string,
    entry: PostingEntry,
  ): Promise<void> {
    const source = await tx.transfer.findFirst({ where: { id: entry.transferId, userId } });
    if (!source) {
      throw new InvalidPostingRequestError('transfer source does not exist for this user');
    }
    this.expectSame('transfer', {
      accountId: [
        entry.entryType === 'TRANSFER_OUT' ? source.fromAccountId : source.toAccountId,
        entry.accountId,
      ],
      amount: [source.amount, entry.amount],
      currencyCode: [source.currencyCode, entry.currencyCode],
      effectiveAt: [source.occurredAt, entry.effectiveAt],
    });
  }

  private async assertMatchesReversal(
    tx: Prisma.TransactionClient,
    userId: string,
    entry: PostingEntry,
  ): Promise<void> {
    const reversal = await tx.reversal.findFirst({ where: { id: entry.reversalId, userId } });
    if (!reversal) {
      throw new InvalidPostingRequestError('reversal source does not exist for this user');
    }
    if (reversal.createdAt.getTime() !== entry.effectiveAt.getTime()) {
      throw new InvalidPostingRequestError('reversal effectiveAt must equal reversals.created_at');
    }
    // Entry reversal harus membalik entry asli pada rekening yang sama dengan nominal yang sama.
    const original = await tx.ledgerEntry.findFirst({
      where: {
        userId,
        accountId: entry.accountId,
        ...(reversal.transactionId
          ? { transactionId: reversal.transactionId }
          : { transferId: reversal.transferId }),
      },
    });
    if (!original) {
      throw new InvalidPostingRequestError('reversal has no original entry on this account');
    }
    const opposite = original.direction === 'DEBIT' ? 'CREDIT' : 'DEBIT';
    if (entry.direction !== opposite || !original.amount.equals(entry.amount)) {
      throw new InvalidPostingRequestError(
        'reversal entry must be the opposite direction of the original entry with the same amount',
      );
    }
  }

  private expectSame(source: string, pairs: Record<string, readonly [unknown, unknown]>): void {
    for (const [field, [expected, actual]] of Object.entries(pairs)) {
      if (!sameValue(expected, actual)) {
        throw new InvalidPostingRequestError(`${field} does not match the ${source} source`);
      }
    }
  }
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (a instanceof Prisma.Decimal && b instanceof Prisma.Decimal) return a.equals(b);
  return a === b;
}
