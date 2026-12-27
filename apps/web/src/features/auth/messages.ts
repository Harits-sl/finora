// Teks error UI Authentication (DEC-053): UI menentukan teks dari `code` dan nama field;
// pesan bahasa Inggris dari API hanya untuk developer dan tidak ditampilkan.
import { ApiError, ApiUnavailableError } from '@/lib/api';
import {
  DISPLAY_NAME_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '@finora/contracts';

/** Satu pesan per field yang mencakup semua aturan server untuk field tersebut. */
export const SERVER_FIELD_MESSAGES: Readonly<Record<string, string>> = {
  email: `Masukkan alamat email yang valid, maksimal ${EMAIL_MAX_LENGTH} karakter.`,
  password: `Password harus ${PASSWORD_MIN_LENGTH}–${PASSWORD_MAX_LENGTH} karakter dan tidak sama dengan email.`,
  newPassword: `Password harus ${PASSWORD_MIN_LENGTH}–${PASSWORD_MAX_LENGTH} karakter dan tidak sama dengan email.`,
  displayName: `Nama tampilan wajib diisi, maksimal ${DISPLAY_NAME_MAX_LENGTH} karakter, tanpa emoji, tab, atau baris baru.`,
  token: 'Tautan tidak valid atau sudah kedaluwarsa.',
  /** `POST /auth/password/change`: password saat ini salah dijawab sebagai error field. */
  currentPassword: 'Password saat ini salah.',
};

export const MESSAGES = {
  invalidCredentials: 'Email atau password salah.',
  unavailable: 'Tidak dapat terhubung ke server. Periksa koneksi Anda lalu coba lagi.',
  unexpected: 'Terjadi kesalahan. Muat ulang halaman lalu coba lagi.',
  rateLimitedLater: 'Terlalu banyak percobaan. Coba lagi nanti.',
  wrongRegistrationPassword: 'Password tidak cocok dengan yang dipakai saat mendaftar.',
  sessionExpired: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
  verificationResent:
    'Jika akun dengan email tersebut belum terverifikasi, tautan verifikasi baru telah dikirim.',
} as const;

export function rateLimitedMessage(retryAfterSeconds: number | undefined): string {
  if (retryAfterSeconds === undefined) {
    return MESSAGES.rateLimitedLater;
  }
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `Terlalu banyak percobaan. Coba lagi dalam ${minutes} menit.`;
}

export interface FormErrors {
  /** Pesan umum di atas form. */
  form?: string;
  fields: Record<string, string>;
}

/**
 * Menerjemahkan error dari API menjadi pesan form. Error field dari server dipetakan ke field
 * yang dikenal form (`knownFields`); sisanya menjadi pesan umum.
 */
export function formErrorsFromApi(error: unknown, knownFields: readonly string[]): FormErrors {
  if (error instanceof ApiUnavailableError) {
    return { form: MESSAGES.unavailable, fields: {} };
  }
  if (!(error instanceof ApiError)) {
    return { form: MESSAGES.unexpected, fields: {} };
  }
  switch (error.code) {
    case 'VALIDATION_ERROR': {
      const fields: Record<string, string> = {};
      let unknownField = false;
      for (const field of Object.keys(error.fieldErrors)) {
        const message = SERVER_FIELD_MESSAGES[field];
        if (knownFields.includes(field) && message !== undefined) {
          fields[field] = message;
        } else {
          unknownField = true;
        }
      }
      return unknownField || Object.keys(fields).length === 0
        ? { form: MESSAGES.unexpected, fields }
        : { fields };
    }
    case 'RATE_LIMITED':
      return { form: rateLimitedMessage(error.retryAfterSeconds), fields: {} };
    default:
      return { form: MESSAGES.unexpected, fields: {} };
  }
}

/** Session tidak berlaku lagi (dicabut, kedaluwarsa, atau password direset di perangkat lain). */
export function isUnauthenticated(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'UNAUTHENTICATED';
}
