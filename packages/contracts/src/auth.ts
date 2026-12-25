// Kontrak endpoint Authentication (docs/05-api/api-endpoints.md, DEC-035, DEC-049, DEC-050).
// Semua tanggal dikirim sebagai string ISO 8601 (UTC).

/** Bentuk response sukses untuk satu objek atau daftar tanpa pagination (IB-26). */
export interface DataEnvelope<T> {
  data: T;
}

/** Cookie berisi token CSRF yang diset saat login; dibaca JavaScript frontend (IB-07, IB-09). */
export const CSRF_COOKIE_NAME = 'finora_csrf';
/** Header tempat frontend mengirim token CSRF pada `POST`, `PUT`, `PATCH`, dan `DELETE`. */
export const CSRF_HEADER_NAME = 'X-CSRF-Token';

/** `POST /auth/register` → `204`. */
export interface RegisterRequest {
  email: string;
  password: string;
  displayName: string;
}

/** `POST /auth/email-verification/confirm` → `204`. */
export interface ConfirmEmailVerificationRequest {
  token: string;
}

/** `POST /auth/email-verification/resend` → `204`. */
export interface ResendEmailVerificationRequest {
  email: string;
}

/** `POST /auth/login` → `200` `DataEnvelope<UserResponse>`. */
export interface LoginRequest {
  email: string;
  password: string;
}

/** `POST /auth/password/forgot` → `204`. */
export interface ForgotPasswordRequest {
  email: string;
}

/** `POST /auth/password/reset` → `204`. */
export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
}

/** `POST /auth/password/change` → `204`. */
export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

/** User aktif, dari `POST /auth/login` dan `GET /auth/me`. */
export interface UserResponse {
  id: string;
  email: string;
  displayName: string;
  isEmailVerified: boolean;
  /** IANA timezone, misalnya `Asia/Jakarta` (DEC-037). */
  timezone: string;
  createdAt: string;
}

/** Item `GET /auth/sessions` → `DataEnvelope<SessionResponse[]>`. */
export interface SessionResponse {
  id: string;
  userAgent: string | null;
  createdAt: string;
  lastActivityAt: string;
  /** Session milik perangkat yang mengirim request ini. */
  isCurrent: boolean;
}
