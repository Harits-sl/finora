import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { Account, AccountType, LedgerEntry } from '../../generated/prisma/client.js';

/** Klien database: `PrismaService` atau transaction client dari pemanggil. */
export type DbClient = PrismaService | Prisma.TransactionClient;

export type AccountRecord = Pick<
  Account,
  'id' | 'name' | 'type' | 'currencyCode' | 'balance' | 'createdAt'
>;

export type LedgerEntryRecord = Pick<
  LedgerEntry,
  | 'id'
  | 'entryType'
  | 'sourceType'
  | 'direction'
  | 'amount'
  | 'currencyCode'
  | 'transactionId'
  | 'transferId'
  | 'reversalId'
  | 'effectiveAt'
  | 'createdAt'
>;

const ACCOUNT_SELECT = {
  id: true,
  name: true,
  type: true,
  currencyCode: true,
  balance: true,
  createdAt: true,
} as const;

const LEDGER_ENTRY_SELECT = {
  id: true,
  entryType: true,
  sourceType: true,
  direction: true,
  amount: true,
  currencyCode: true,
  transactionId: true,
  transferId: true,
  reversalId: true,
  effectiveAt: true,
  createdAt: true,
} as const;

/**
 * Persistence Accounts. Tidak pernah menulis `balance` atau `ledger_entries`: itu hanya milik
 * `AccountsPostingService` (DEC-023). Semua query dibatasi `userId` dan rekening aktif.
 */
@Injectable()
export class AccountsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listActive(
    userId: string,
    page: { skip: number; take: number },
  ): Promise<{ items: AccountRecord[]; total: number }> {
    const where = { userId, deletedAt: null };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.account.findMany({
        where,
        select: ACCOUNT_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...page,
      }),
      this.prisma.account.count({ where }),
    ]);
    return { items, total };
  }

  /** Total saldo rekening aktif per currency, dijumlahkan database. */
  async totalsByCurrency(
    userId: string,
  ): Promise<{ currencyCode: string; balance: Prisma.Decimal }[]> {
    const groups = await this.prisma.account.groupBy({
      by: ['currencyCode'],
      where: { userId, deletedAt: null },
      _sum: { balance: true },
      orderBy: { currencyCode: 'asc' },
    });
    return groups.map((group) => ({
      currencyCode: group.currencyCode,
      balance: group._sum.balance ?? new Prisma.Decimal(0),
    }));
  }

  findActive(client: DbClient, userId: string, id: string): Promise<AccountRecord | null> {
    return client.account.findFirst({
      where: { id, userId, deletedAt: null },
      select: ACCOUNT_SELECT,
    });
  }

  findOwned(
    client: DbClient,
    userId: string,
    id: string,
  ): Promise<{ currencyCode: string; deletedAt: Date | null } | null> {
    return client.account.findFirst({
      where: { id, userId },
      select: { currencyCode: true, deletedAt: true },
    });
  }

  /** `balance` tidak diisi: nilainya dibentuk posting service bersama ledger (DEC-026). */
  create(
    client: DbClient,
    data: { userId: string; name: string; type: AccountType; currencyCode: string },
  ): Promise<AccountRecord> {
    return client.account.create({ data, select: ACCOUNT_SELECT });
  }

  /** `false` bila rekening tidak ada, bukan milik pengguna, atau sudah dihapus. */
  async updateAttributes(
    client: DbClient,
    userId: string,
    id: string,
    data: { name?: string; type?: AccountType },
  ): Promise<boolean> {
    const result = await client.account.updateMany({
      where: { id, userId, deletedAt: null },
      data,
    });
    return result.count === 1;
  }

  /**
   * Mengunci baris rekening aktif milik pengguna dengan mode yang sama dengan posting service
   * (`FOR NO KEY UPDATE`, IB-22), sehingga pemeriksaan saldo dan soft delete bertemu di lock yang
   * sama dengan posting bersamaan (DEC-032).
   */
  async lockActive(
    tx: Prisma.TransactionClient,
    userId: string,
    id: string,
  ): Promise<{ balance: Prisma.Decimal } | null> {
    const rows = await tx.$queryRaw<{ balance: string }[]>(Prisma.sql`
      SELECT balance::text AS balance
      FROM accounts
      WHERE id = ${id}::uuid AND user_id = ${userId}::uuid AND deleted_at IS NULL
      FOR NO KEY UPDATE
    `);
    const row = rows[0];
    return row ? { balance: new Prisma.Decimal(row.balance) } : null;
  }

  async markDeleted(tx: Prisma.TransactionClient, id: string): Promise<void> {
    await tx.account.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  async listLedgerEntries(
    accountId: string,
    page: { skip: number; take: number },
  ): Promise<{ items: LedgerEntryRecord[]; total: number }> {
    const where = { accountId };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.ledgerEntry.findMany({
        where,
        select: LEDGER_ENTRY_SELECT,
        // DEC-029: riwayat saldo mengikuti waktu pergerakan.
        orderBy: [{ effectiveAt: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
        ...page,
      }),
      this.prisma.ledgerEntry.count({ where }),
    ]);
    return { items, total };
  }

  /** Saldo historis: credit − debit entry dengan `effective_at` ≤ `asOf` (DEC-025, DEC-041). */
  async historicalBalance(accountId: string, asOf: Date): Promise<Prisma.Decimal> {
    const rows = await this.prisma.$queryRaw<{ total: string }[]>(Prisma.sql`
      SELECT COALESCE(SUM(CASE direction WHEN 'CREDIT' THEN amount ELSE -amount END), 0)::text AS total
      FROM ledger_entries
      WHERE account_id = ${accountId}::uuid AND effective_at <= ${asOf}
    `);
    return new Prisma.Decimal(rows[0]?.total ?? '0');
  }
}
