import { generalMessage } from '@/features/finance/use-api';
import { ApiError, ApiUnavailableError } from '@/lib/api';
import { isZeroAmount, parseAmountInput } from '@/lib/money';
import { NOTE_MAX_LENGTH, NOTE_PATTERN, type ErrorCode } from '@finora/contracts';

const CODE_MESSAGES: Partial<Record<ErrorCode, string>> = {
  INSUFFICIENT_BALANCE: 'Saldo rekening tidak mencukupi.',
  ACCOUNT_NOT_ACTIVE: 'Rekening terkait sudah dihapus sehingga aksi ini tidak dapat dilakukan.',
  CATEGORY_NOT_AVAILABLE: 'Kategori ini sudah tidak tersedia. Pilih kategori lain.',
  CATEGORY_TYPE_MISMATCH: 'Kategori tidak sesuai dengan tipe transaksi.',
  CURRENCY_MISMATCH: 'Kedua rekening harus memakai mata uang yang sama.',
  ALREADY_REVERSED: 'Sudah dibatalkan sebelumnya. Muat ulang halaman.',
  NOT_FOUND: 'Data tidak ditemukan. Muat ulang halaman.',
};

export function financeMessage(error: unknown): string {
  if (error instanceof ApiUnavailableError) {
    return 'Server tidak dapat dihubungi. Periksa daftar sebelum mencoba lagi.';
  }
  return (
    (error instanceof ApiError ? CODE_MESSAGES[error.code] : undefined) ?? generalMessage(error)
  );
}

export const FIELD_MESSAGES = {
  amount: 'Masukkan nominal lebih dari nol, misalnya 50000 atau 1.500,50.',
  occurredAt: 'Tanggal tidak valid atau berada di masa depan.',
  note: `Catatan maksimal ${NOTE_MAX_LENGTH} karakter, tanpa emoji.`,
  reason: `Alasan wajib diisi, maksimal ${NOTE_MAX_LENGTH} karakter, tanpa emoji.`,
  toAccountId: 'Rekening tujuan harus berbeda dari rekening asal.',
} as const;

const NOTE = new RegExp(NOTE_PATTERN, 'u');

export function validateAmount(value: string): true | string {
  const amount = parseAmountInput(value);
  return (amount !== undefined && !isZeroAmount(amount)) || FIELD_MESSAGES.amount;
}

export function validateNote(value: string): true | string {
  const note = value.trim();
  return (note.length <= NOTE_MAX_LENGTH && NOTE.test(note)) || FIELD_MESSAGES.note;
}

export function validateReason(value: string): true | string {
  const reason = value.trim();
  return (reason !== '' && validateNote(reason) === true) || FIELD_MESSAGES.reason;
}

/** `"1500000.5000"` dari API menjadi isian form `"1500000,5"`. */
export function toAmountInput(amount: string): string {
  return amount.replace(/\.?0+$/, '').replace('.', ',');
}
