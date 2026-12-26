// Kontrak endpoint Transfers (docs/05-api/api-endpoints.md, DEC-010, DEC-044, DEC-046).
import type { ResourceReference, ReversalSummary } from './transactions.js';

/** `POST /transfers` → `201` `DataEnvelope<TransferResponse>`. `Idempotency-Key` wajib. */
export interface CreateTransferRequest {
  fromAccountId: string;
  toAccountId: string;
  amount: string;
  /** ISO 8601 dengan offset; default waktu server, tidak boleh di masa depan (DEC-044). */
  occurredAt?: string;
  note?: string | null;
}

/** Transfer tidak dapat diedit; koreksi lewat reversal (DEC-054). */
export interface TransferResponse {
  id: string;
  fromAccount: ResourceReference;
  toAccount: ResourceReference;
  amount: string;
  currencyCode: string;
  note: string | null;
  occurredAt: string;
  createdAt: string;
  reversal: ReversalSummary | null;
}
