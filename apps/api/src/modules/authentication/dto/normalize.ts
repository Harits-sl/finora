import type { TransformFnParams } from 'class-transformer';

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
