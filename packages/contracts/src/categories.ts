// Kontrak endpoint Categories (docs/05-api/api-endpoints.md, DEC-014, DEC-040, DEC-046).

export const TRANSACTION_TYPES = ['INCOME', 'EXPENSE'] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

/** Nama kategori 1–100 karakter setelah `trim`, mengikuti nama rekening. */
export const CATEGORY_NAME_MAX_LENGTH = 100;

/** `POST /categories` → `201` `DataEnvelope<CategoryResponse>`. */
export interface CreateCategoryRequest {
  name: string;
  type: TransactionType;
}

/** `PATCH /categories/{id}`: `type` tidak dapat diubah. */
export interface UpdateCategoryRequest {
  name?: string;
}

/** `GET /categories` → `{ data: CategoryResponse[] }`, tanpa pagination. */
export interface CategoryResponse {
  id: string;
  name: string;
  type: TransactionType;
  isSystem: boolean;
  isHidden: boolean;
  /** Identitas tetap system category (misalnya `OTHER_EXPENSE`); `null` untuk kategori pengguna. */
  systemKey: string | null;
  createdAt: string;
}
