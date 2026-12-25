import { createHash, randomBytes } from 'node:crypto';

const TOKEN_BYTES = 32;

// Masa berlaku token (IB-12).
export const EMAIL_VERIFICATION_TOKEN_TTL_HOURS = 24;
export const PASSWORD_RESET_TOKEN_TTL_HOURS = 1;

// Session (DEC-009, CLAUDE.md §6, IB-04).
export const SESSION_IDLE_TIMEOUT_HOURS = 7 * 24;
export const SESSION_ABSOLUTE_TIMEOUT_HOURS = 30 * 24;
export const SESSION_ACTIVITY_INTERVAL_MS = 5 * 60 * 1000;

export interface GeneratedToken {
  /** Nilai mentah: hanya dikirim ke pengguna, tidak pernah disimpan atau dicatat di log. */
  readonly token: string;
  /** SHA-256 dari token; satu-satunya yang disimpan di database. */
  readonly tokenHash: string;
}

/** Token acak 32 byte (IB-12), base64url agar aman di URL. */
export function generateToken(): GeneratedToken {
  const token = randomBytes(TOKEN_BYTES).toString('base64url');
  return { token, tokenHash: hashToken(token) };
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function hoursFrom(now: Date, hours: number): Date {
  return new Date(now.getTime() + hours * 60 * 60 * 1000);
}
