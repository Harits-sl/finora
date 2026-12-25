// Katalog error code API (DEC-027, docs/05-api/api-overview.md).
// Klien menentukan perilaku dari `code`, bukan dari status atau title.
export const ERROR_DEFINITIONS = {
  VALIDATION_ERROR: { status: 400, title: 'Validation Error' },
  UNAUTHENTICATED: { status: 401, title: 'Unauthenticated' },
  CSRF_INVALID: { status: 403, title: 'CSRF Token Invalid' },
  EMAIL_NOT_VERIFIED: { status: 403, title: 'Email Not Verified' },
  NOT_FOUND: { status: 404, title: 'Not Found' },
  CONFLICT: { status: 409, title: 'Conflict' },
  ALREADY_REVERSED: { status: 409, title: 'Already Reversed' },
  IDEMPOTENCY_KEY_REUSED: { status: 409, title: 'Idempotency Key Reused' },
  CATEGORY_NAME_TAKEN: { status: 409, title: 'Category Name Taken' },
  INSUFFICIENT_BALANCE: { status: 422, title: 'Insufficient Balance' },
  ACCOUNT_BALANCE_NOT_ZERO: { status: 422, title: 'Account Balance Not Zero' },
  ACCOUNT_NOT_ACTIVE: { status: 422, title: 'Account Not Active' },
  CURRENCY_MISMATCH: { status: 422, title: 'Currency Mismatch' },
  CATEGORY_TYPE_MISMATCH: { status: 422, title: 'Category Type Mismatch' },
  CATEGORY_NOT_AVAILABLE: { status: 422, title: 'Category Not Available' },
  CATEGORY_NOT_HIDEABLE: { status: 422, title: 'Category Not Hideable' },
  RATE_LIMITED: { status: 429, title: 'Too Many Requests' },
  INTERNAL_ERROR: { status: 500, title: 'Internal Server Error' },
} as const satisfies Record<string, { status: number; title: string }>;

export type ErrorCode = keyof typeof ERROR_DEFINITIONS;

/** Response error RFC 9457 Problem Details dengan `code` internal (DEC-018). */
export interface ProblemDetails {
  type: 'about:blank';
  title: string;
  status: number;
  code: ErrorCode;
  detail?: string;
  /** Hanya untuk VALIDATION_ERROR; kunci = nama field request (camelCase, DEC-028). */
  errors?: Record<string, string[]>;
}
