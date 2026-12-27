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

/** Batas field Authentication, dipakai validasi DTO API dan validasi cepat di form web. */
/** Email maksimal 254 karakter (RFC 5321, DEC-050). */
export const EMAIL_MAX_LENGTH = 254;
/** Kebijakan password IB-10: panjang saja, tanpa aturan komposisi, tidak sama dengan email. */
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;
/** `displayName` 1–100 karakter setelah `trim` (DEC-050). */
export const DISPLAY_NAME_MAX_LENGTH = 100;

/** `POST /auth/register` → `204`. */
export interface RegisterRequest {
  email: string;
  password: string;
  displayName: string;
}

/** `POST /auth/email-verification/confirm` → `204`. */
export interface ConfirmEmailVerificationRequest {
  token: string;
  /** Password pendaftaran (DEC-056). */
  password: string;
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
