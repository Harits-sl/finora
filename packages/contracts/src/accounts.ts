// Kontrak endpoint Accounts (docs/05-api/api-endpoints.md, DEC-026, DEC-030, DEC-032, DEC-038).
// Nominal dikirim sebagai string empat desimal (DEC-030); tanggal sebagai string ISO 8601.

import type { PageMeta } from './pagination.js';

export const ACCOUNT_TYPES = ['CASH', 'BANK', 'E_WALLET', 'OTHER'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** Nama rekening 1–100 karakter setelah `trim` (PROPOSED, mengikuti batas `displayName`). */
export const ACCOUNT_NAME_MAX_LENGTH = 100;

/** MVP hanya IDR; schema siap multi-currency (DEC-013). */
export const SUPPORTED_CURRENCY_CODES = ['IDR'] as const;
export const DEFAULT_CURRENCY_CODE = 'IDR';

/** `POST /accounts` → `201` `DataEnvelope<AccountResponse>`. Header `Idempotency-Key` wajib (DEC-033). */
export interface CreateAccountRequest {
  name: string;
  type: AccountType;
  currencyCode?: string;
  /** String nominal ≥ 0; default `"0.0000"`. Saldo > 0 dicatat sebagai ledger entry OPENING_BALANCE. */
  openingBalance?: string;
}

/** `PATCH /accounts/{id}`: hanya atribut non-finansial (DEC-038). */
export interface UpdateAccountRequest {
  name?: string;
  type?: AccountType;
}

export interface AccountResponse {
  id: string;
  name: string;
  type: AccountType;
  currencyCode: string;
  balance: string;
  createdAt: string;
}

export const LEDGER_ENTRY_TYPES = [
  'OPENING_BALANCE',
  'INCOME',
  'EXPENSE',
  'TRANSFER_OUT',
  'TRANSFER_IN',
  'REVERSAL',
] as const;
export type LedgerEntryType = (typeof LEDGER_ENTRY_TYPES)[number];

export const LEDGER_SOURCE_TYPES = [
  'ACCOUNT_OPENING',
  'TRANSACTION',
  'TRANSFER',
  'REVERSAL',
] as const;
export type LedgerSourceType = (typeof LEDGER_SOURCE_TYPES)[number];

/** Item `GET /accounts/{id}/ledger-entries` (DEC-043). ID sumber yang tidak berlaku bernilai `null`. */
export interface LedgerEntryResponse {
  id: string;
  entryType: LedgerEntryType;
  sourceType: LedgerSourceType;
  direction: 'DEBIT' | 'CREDIT';
  amount: string;
  currencyCode: string;
  transactionId: string | null;
  transferId: string | null;
  reversalId: string | null;
  effectiveAt: string;
  createdAt: string;
}

/** Jumlah saldo seluruh rekening aktif pengguna untuk satu currency (DEC-013: tidak dicampur). */
export interface CurrencyTotal {
  currencyCode: string;
  balance: string;
}

/** `GET /accounts`: daftar ber-pagination; `meta.totals` mencakup semua halaman. */
export interface AccountListResponse {
  data: AccountResponse[];
  meta: PageMeta & { totals: CurrencyTotal[] };
}

/** `GET /accounts/{id}/balance` (IB-28). `asOf` hanya ada pada saldo historis. */
export interface AccountBalanceResponse {
  type: 'CURRENT' | 'HISTORICAL';
  currencyCode: string;
  asOf: string | null;
  balance: string;
}
