import type { TransformFnParams } from 'class-transformer';
import { SINGLE_LINE_TEXT_PATTERN } from '@finora/contracts';
import { buildMessage, ValidateBy } from 'class-validator';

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

const singleLine = new RegExp(SINGLE_LINE_TEXT_PATTERN, 'u');

/**
 * Menolak karakter kontrol dan pemisah baris (PostgreSQL bahkan tidak dapat menyimpan NUL).
 * Nilai non-string diloloskan: itu urusan validator tipe, agar pesannya tidak menyesatkan.
 */
export function HasNoControlCharacters(): PropertyDecorator {
  return ValidateBy({
    name: 'hasNoControlCharacters',
    validator: {
      validate: (value) => typeof value !== 'string' || singleLine.test(value),
      defaultMessage: buildMessage(() => '$property must not contain control characters'),
    },
  });
}
