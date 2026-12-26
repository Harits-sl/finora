// Validasi cepat di form auth (ui-ux-guidelines: server tetap memvalidasi ulang).
// Batas diambil dari packages/contracts, sama dengan DTO API.
import {
  DISPLAY_NAME_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  SINGLE_LINE_TEXT_PATTERN,
} from '@finora/contracts';

// Pemeriksaan bentuk saja; server (class-validator `IsEmail`) yang menentukan.
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(email: string): string | undefined {
  const value = email.trim();
  if (value === '') return 'Email wajib diisi.';
  if (value.length > EMAIL_MAX_LENGTH) return `Email maksimal ${EMAIL_MAX_LENGTH} karakter.`;
  if (!EMAIL_SHAPE.test(value)) return 'Masukkan alamat email yang valid.';
  return undefined;
}

/** Kebijakan password baru (IB-10): panjang saja dan tidak sama dengan email. */
export function validateNewPassword(password: string, email: string): string | undefined {
  if (password === '') return 'Password wajib diisi.';
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Password minimal ${PASSWORD_MIN_LENGTH} karakter.`;
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return `Password maksimal ${PASSWORD_MAX_LENGTH} karakter.`;
  }
  if (email !== '' && password.trim().toLowerCase() === email.trim().toLowerCase()) {
    return 'Password tidak boleh sama dengan email.';
  }
  return undefined;
}

const SINGLE_LINE = new RegExp(SINGLE_LINE_TEXT_PATTERN, 'u');

export function validateDisplayName(displayName: string): string | undefined {
  const value = displayName.trim();
  if (value === '') return 'Nama tampilan wajib diisi.';
  if (value.length > DISPLAY_NAME_MAX_LENGTH) {
    return `Nama tampilan maksimal ${DISPLAY_NAME_MAX_LENGTH} karakter.`;
  }
  if (!SINGLE_LINE.test(value)) {
    return 'Nama tampilan tidak boleh berisi tab, baris baru, atau karakter kontrol lain.';
  }
  return undefined;
}

/** Membuang field tanpa error, agar objek kosong berarti form valid. */
export function compactErrors(errors: Record<string, string | undefined>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(errors).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
}

/** Nilai teks field form; `File` (tidak dipakai form auth) dianggap kosong. */
export function formText(data: FormData, name: string): string {
  const value = data.get(name);
  return typeof value === 'string' ? value : '';
}
