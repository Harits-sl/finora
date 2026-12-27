import type { TransformFnParams } from 'class-transformer';
import { NAME_PATTERN } from '@finora/contracts';
import { buildMessage, ValidateBy } from 'class-validator';

// Nilai non-string dibiarkan apa adanya agar ditolak oleh validator tipe, bukan diubah diam-diam.

/**
 * Email disimpan sebagai `lower(btrim(email))` (CHECK `users_email_normalized_check`) dalam bentuk
 * Unicode NFC, karena `@nestjs/authentication` mencari akun dengan bentuk itu.
 */
export function normalizeEmailValue(value: string): string {
  // NFC diulang setelah huruf kecil: hasilnya harus tetap sama bila dinormalisasi lagi.
  return value.trim().normalize('NFC').toLowerCase().normalize('NFC');
}

export function normalizeEmail({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? normalizeEmailValue(value) : value;
}

export function trimString({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

const namePattern = new RegExp(NAME_PATTERN, 'u');
const controlCharacter = /\p{Cc}|\p{Zl}|\p{Zp}/u;

// Nilai non-string diloloskan: itu urusan validator tipe, agar pesannya tidak menyesatkan.
function stringRule(name: string, isValid: (value: string) => boolean, message: string) {
  return ValidateBy({
    name,
    validator: {
      validate: (value) => typeof value !== 'string' || isValid(value),
      defaultMessage: buildMessage(() => `$property ${message}`),
    },
  });
}

/** Untuk email login: PostgreSQL tidak dapat menyimpan NUL, sehingga query akan gagal `500`. */
export function HasNoControlCharacters(): PropertyDecorator {
  return stringRule(
    'hasNoControlCharacters',
    (value) => !controlCharacter.test(value),
    'must not contain control characters',
  );
}

/** Aturan nama (`NAME_PATTERN`). */
export function IsPlainName(): PropertyDecorator {
  return stringRule(
    'isPlainName',
    (value) => namePattern.test(value),
    'must not contain emoji, invisible, or control characters',
  );
}
