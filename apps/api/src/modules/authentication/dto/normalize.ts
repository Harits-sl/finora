import type { TransformFnParams } from 'class-transformer';
import { Matches } from 'class-validator';

// Nilai non-string dibiarkan apa adanya agar ditolak oleh validator tipe, bukan diubah diam-diam.

/** Email disimpan sebagai `lower(btrim(email))` (CHECK `users_email_normalized_check`). */
export function normalizeEmailValue(value: string): string {
  return value.trim().toLowerCase();
}

export function normalizeEmail({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? normalizeEmailValue(value) : value;
}

export function trimString({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

/** Teks satu baris: karakter kontrol ditolak; PostgreSQL bahkan tidak dapat menyimpan NUL. */
export function HasNoControlCharacters(): PropertyDecorator {
  return Matches(/^\P{Cc}*$/u, { message: '$property must not contain control characters' });
}
