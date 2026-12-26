import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';

/** Klien database apa pun (PrismaService atau transaction client); rekonsiliasi hanya membaca. */
type ReadClient = Pick<Prisma.TransactionClient, '$queryRaw'>;

export type LedgerInvariant =
  | 'TRANSACTION_ENTRY'
  | 'TRANSFER_ENTRIES'
  | 'REVERSAL_OF_TRANSACTION'
  | 'REVERSAL_OF_TRANSFER'
  | 'OPENING_BALANCE_TIME'
  | 'ACCOUNT_BALANCE';

export interface InvariantViolation {
  readonly invariant: LedgerInvariant;
  /** ID entitas pelanggar: transaksi, transfer, reversal, ledger entry opening balance, atau rekening. */
  readonly id: string;
}

export interface BalanceMismatch {
  readonly accountId: string;
  readonly storedBalance: Prisma.Decimal;
  readonly ledgerBalance: Prisma.Decimal;
}

export interface ReconciliationScope {
  /** Membatasi pemeriksaan pada satu pengguna; tanpa ini seluruh data diperiksa (CLI, test). */
  readonly userId?: string;
}

interface IdRow {
  id: string;
}

/**
 * Rekonsiliasi saldo dan invariant ledger ↔ sumber (DEC-023, DEC-046 P-17). Hanya melaporkan;
 * tidak memperbaiki apa pun, karena ledger adalah source of truth dan perbaikan data finansial
 * harus lewat jalur normal. Hasil kosong berarti konsisten.
 */
@Injectable()
export class AccountsReconciliationService {
  /** Rekening yang `accounts.balance`-nya berbeda dari credit − debit seluruh ledger-nya. */
  async reconcileBalances(
    client: ReadClient,
    scope: ReconciliationScope = {},
  ): Promise<BalanceMismatch[]> {
    const userId = scope.userId ?? null;
    const rows = await client.$queryRaw<
      { id: string; stored: string; ledger: string }[]
    >(Prisma.sql`
      SELECT a.id::text AS id, a.balance::text AS stored, COALESCE(s.total, 0)::text AS ledger
      FROM accounts a
      LEFT JOIN (
        SELECT account_id,
               SUM(CASE direction WHEN 'CREDIT' THEN amount ELSE -amount END) AS total
        FROM ledger_entries
        GROUP BY account_id
      ) s ON s.account_id = a.id
      WHERE (${userId}::uuid IS NULL OR a.user_id = ${userId}::uuid)
        AND a.balance <> COALESCE(s.total, 0)
      ORDER BY a.id
    `);
    return rows.map((row) => ({
      accountId: row.id,
      storedBalance: new Prisma.Decimal(row.stored),
      ledgerBalance: new Prisma.Decimal(row.ledger),
    }));
  }

  /** Seluruh invariant P-17 beserta saldo; dijalankan integration test setelah setiap skenario finansial. */
  async findInvariantViolations(
    client: ReadClient,
    scope: ReconciliationScope = {},
  ): Promise<InvariantViolation[]> {
    const userId = scope.userId ?? null;
    const queries: Record<Exclude<LedgerInvariant, 'ACCOUNT_BALANCE'>, Prisma.Sql> = {
      // Tepat satu entry per transaksi, sesuai type, rekening, nominal, dan waktu.
      TRANSACTION_ENTRY: Prisma.sql`
        SELECT t.id::text AS id
        FROM transactions t
        LEFT JOIN ledger_entries l ON l.transaction_id = t.id
        WHERE (${userId}::uuid IS NULL OR t.user_id = ${userId}::uuid)
          AND (l.id IS NULL
            OR l.entry_type::text <> t.type::text
            OR l.direction::text <> CASE t.type::text WHEN 'INCOME' THEN 'CREDIT' ELSE 'DEBIT' END
            OR l.account_id <> t.account_id
            OR l.amount <> t.amount
            OR l.currency_code <> t.currency_code
            OR l.effective_at <> t.occurred_at)`,
      // Tepat dua entry per transfer: debit di rekening asal, credit di rekening tujuan.
      TRANSFER_ENTRIES: Prisma.sql`
        SELECT t.id::text AS id
        FROM transfers t
        LEFT JOIN ledger_entries o ON o.transfer_id = t.id AND o.entry_type = 'TRANSFER_OUT'
        LEFT JOIN ledger_entries i ON i.transfer_id = t.id AND i.entry_type = 'TRANSFER_IN'
        WHERE (${userId}::uuid IS NULL OR t.user_id = ${userId}::uuid)
          AND (o.id IS NULL OR i.id IS NULL
            OR (SELECT count(*) FROM ledger_entries x WHERE x.transfer_id = t.id) <> 2
            OR o.account_id <> t.from_account_id OR i.account_id <> t.to_account_id
            OR o.amount <> t.amount OR i.amount <> t.amount
            OR o.effective_at <> t.occurred_at OR i.effective_at <> t.occurred_at)`,
      // Reversal transaksi: satu entry yang membalik entry asli, efektif saat reversal dibuat.
      REVERSAL_OF_TRANSACTION: Prisma.sql`
        SELECT r.id::text AS id
        FROM reversals r
        JOIN ledger_entries o ON o.transaction_id = r.transaction_id
        WHERE r.transaction_id IS NOT NULL
          AND (${userId}::uuid IS NULL OR r.user_id = ${userId}::uuid)
          AND ((SELECT count(*) FROM ledger_entries x WHERE x.reversal_id = r.id) <> 1
            OR NOT EXISTS (
              SELECT 1 FROM ledger_entries l
              WHERE l.reversal_id = r.id AND l.account_id = o.account_id AND l.amount = o.amount
                AND l.direction <> o.direction AND l.effective_at = r.created_at))`,
      // Reversal transfer: credit di rekening asal dan debit di rekening tujuan.
      REVERSAL_OF_TRANSFER: Prisma.sql`
        SELECT r.id::text AS id
        FROM reversals r
        JOIN transfers t ON t.id = r.transfer_id
        WHERE (${userId}::uuid IS NULL OR r.user_id = ${userId}::uuid)
          AND ((SELECT count(*) FROM ledger_entries x WHERE x.reversal_id = r.id) <> 2
            OR NOT EXISTS (
              SELECT 1 FROM ledger_entries l
              WHERE l.reversal_id = r.id AND l.account_id = t.from_account_id
                AND l.direction = 'CREDIT' AND l.amount = t.amount AND l.effective_at = r.created_at)
            OR NOT EXISTS (
              SELECT 1 FROM ledger_entries l
              WHERE l.reversal_id = r.id AND l.account_id = t.to_account_id
                AND l.direction = 'DEBIT' AND l.amount = t.amount AND l.effective_at = r.created_at))`,
      // Opening balance efektif saat rekening dibuat (DEC-026).
      OPENING_BALANCE_TIME: Prisma.sql`
        SELECT l.id::text AS id
        FROM ledger_entries l
        JOIN accounts a ON a.id = l.account_id
        WHERE l.entry_type = 'OPENING_BALANCE'
          AND (${userId}::uuid IS NULL OR l.user_id = ${userId}::uuid)
          AND l.effective_at <> a.created_at`,
    };

    const violations: InvariantViolation[] = [];
    for (const [invariant, query] of Object.entries(queries) as [
      Exclude<LedgerInvariant, 'ACCOUNT_BALANCE'>,
      Prisma.Sql,
    ][]) {
      const rows = await client.$queryRaw<IdRow[]>(query);
      violations.push(...rows.map((row) => ({ invariant, id: row.id })));
    }
    const mismatches = await this.reconcileBalances(client, scope);
    violations.push(
      ...mismatches.map((mismatch) => ({
        invariant: 'ACCOUNT_BALANCE' as const,
        id: mismatch.accountId,
      })),
    );
    return violations;
  }
}
