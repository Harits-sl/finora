import { randomBytes } from 'node:crypto';
import { argon2id, hash, verify } from 'argon2';

// Kebijakan password (IB-10, DEC-047): panjang saja, tanpa aturan komposisi.
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

// Parameter minimum OWASP (IB-11). Hash menyimpan parameternya sendiri, sehingga hash lama tetap
// dapat diverifikasi bila nilai ini dinaikkan setelah diukur ulang di VPS.
const ARGON2_OPTIONS = {
  type: argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  return verify(passwordHash, password);
}

let dummyHash: Promise<string> | undefined;

/**
 * Menjalankan verifikasi Argon2 terhadap hash dummy untuk email yang tidak dikenal, agar lama
 * respons login tidak membedakan email terdaftar dan tidak (DEC-050). Selalu `false`.
 */
export async function verifyAgainstDummy(password: string): Promise<false> {
  dummyHash ??= hashPassword(randomBytes(32).toString('base64url'));
  await verify(await dummyHash, password);
  return false;
}

/**
 * Aturan password yang membutuhkan konteks pengguna (IB-10): tidak boleh sama dengan email.
 * Perbandingan mengabaikan huruf besar/kecil dan spasi di tepi, karena email disimpan ternormalisasi.
 * Panjang divalidasi di DTO. Mengembalikan pesan error, atau `null` bila password memenuhi aturan.
 */
export function passwordPolicyViolation(password: string, normalizedEmail: string): string | null {
  if (password.trim().toLowerCase() === normalizedEmail) {
    return 'Password must not be the same as the email';
  }
  return null;
}
