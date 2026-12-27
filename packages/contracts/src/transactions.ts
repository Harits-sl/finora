// Kontrak endpoint Transactions (docs/05-api/api-endpoints.md, DEC-024, DEC-040, DEC-046).
import type { TransactionType } from './categories.js';

export const NOTE_MAX_LENGTH = 500;
export const SEARCH_MAX_LENGTH = 100;

/** `POST /transactions` → `201` `DataEnvelope<TransactionResponse>`. `Idempotency-Key` wajib. */
export interface CreateTransactionRequest {
  accountId: string;
  categoryId: string;
  type: TransactionType;
  amount: string;
  /** ISO 8601 dengan offset; default waktu server, tidak boleh di masa depan (DEC-044). */
  occurredAt?: string;
  note?: string | null;
}

/** `PATCH /transactions/{id}`: hanya metadata (DEC-024). `note: null` menghapus catatan. */
export interface UpdateTransactionRequest {
  categoryId?: string;
  note?: string | null;
}

export interface ResourceReference {
  id: string;
  name: string;
  isDeleted: boolean;
}

export const REASON_MAX_LENGTH = 500;

/**
 * `POST /transactions/{id}/reversal` dan `POST /transfers/{id}/reversal` → `201`
 * `DataEnvelope<ReversalSummary>`. Waktu reversal ditentukan server (DEC-044).
 */
export interface CreateReversalRequest {
  reason: string;
}

export interface ReversalSummary {
  id: string;
  reason: string;
  createdAt: string;
}

export interface TransactionResponse {
  id: string;
  account: ResourceReference;
  category: ResourceReference;
  type: TransactionType;
  amount: string;
  currencyCode: string;
  note: string | null;
  occurredAt: string;
  createdAt: string;
  updatedAt: string;
  reversal: ReversalSummary | null;
}
