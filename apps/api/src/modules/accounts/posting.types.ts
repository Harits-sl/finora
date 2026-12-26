import type {
  LedgerDirection,
  LedgerEntryType,
  LedgerSourceType,
  Prisma,
} from '../../generated/prisma/client.js';

/** Satu ledger entry yang diminta modul pemanggil (DEC-043, IB-21). */
export interface PostingEntry {
  readonly accountId: string;
  readonly entryType: LedgerEntryType;
  readonly sourceType: LedgerSourceType;
  readonly direction: LedgerDirection;
  /** Positif, maksimal 4 desimal dan 15 digit integer (DEC-030). */
  readonly amount: Prisma.Decimal;
  readonly currencyCode: string;
  /** FK sumber; tepat satu sesuai kombinasi `entryType`/`sourceType`, kecuali OPENING_BALANCE. */
  readonly transactionId?: string;
  readonly transferId?: string;
  readonly reversalId?: string;
  /** Waktu efektif (DEC-041): `occurred_at` untuk transaksi/transfer, `reversals.created_at` untuk reversal. */
  readonly effectiveAt: Date;
}

/** Satu operasi finansial: seluruh entry diproses sebagai satu batch atomik (DEC-023). */
export interface PostingRequest {
  /** Dari session terverifikasi, tidak pernah dari body request. */
  readonly userId: string;
  readonly entries: readonly PostingEntry[];
}

export interface PostedEntry {
  readonly id: string;
  readonly accountId: string;
  readonly direction: LedgerDirection;
  readonly amount: Prisma.Decimal;
}

export interface PostingResult {
  readonly entries: readonly PostedEntry[];
  /** Saldo akhir setiap rekening yang tersentuh, setelah seluruh entry diterapkan. */
  readonly balances: ReadonlyMap<string, Prisma.Decimal>;
}
