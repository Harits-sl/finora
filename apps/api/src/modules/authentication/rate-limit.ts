import { type CustomDecorator, SetMetadata } from '@nestjs/common';
import { normalizeIp } from '@nestjs/throttler';
import { normalizeEmailValue } from './dto/normalize.js';
import type { AuthenticatedRequest } from './session-auth.js';

/**
 * Satu batas rate limit (IB-14): paling banyak `limit` request per `windowMs` untuk setiap nilai
 * `track`. Request ke-`limit + 1` diblokir selama `windowMs`.
 */
export interface RateLimitRule {
  /** Unik per aturan; menjadi bagian kunci hitungan sehingga aturan tidak berbagi hitungan. */
  readonly name: string;
  readonly limit: number;
  readonly windowMs: number;
  /** Identitas yang dihitung; `undefined` = aturan dilewati (misalnya body tanpa email). */
  readonly track: (request: AuthenticatedRequest) => string | undefined;
}

export const RATE_LIMIT_RULES = 'finora:rateLimitRules';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/**
 * IP klien. `request.ip` sudah memperhitungkan `trust proxy` (IB-15); IPv6 dihitung per
 * prefix /64 karena satu pelanggan biasanya mendapat satu blok /64.
 */
function byIp(request: AuthenticatedRequest): string {
  return normalizeIp(request.ip ?? request.socket.remoteAddress ?? 'unknown');
}

/**
 * Email dari body, dinormalisasi sama seperti DTO, agar variasi huruf besar atau spasi tidak
 * menghasilkan hitungan baru. Guard berjalan sebelum validasi DTO, jadi body belum tervalidasi.
 */
function byEmail(request: AuthenticatedRequest): string | undefined {
  const email: unknown = (request.body as Record<string, unknown> | undefined)?.email;
  return typeof email === 'string' ? normalizeEmailValue(email) : undefined;
}

function byEmailAndIp(request: AuthenticatedRequest): string | undefined {
  const email = byEmail(request);
  return email === undefined ? undefined : `${email}\n${byIp(request)}`;
}

function byToken(request: AuthenticatedRequest): string | undefined {
  const token: unknown = (request.body as Record<string, unknown> | undefined)?.token;
  return typeof token === 'string' ? token : undefined;
}

function byUser(request: AuthenticatedRequest): string | undefined {
  return request.user?.userId;
}

/** Batas per endpoint: IB-14 beserta amandemennya, dan konfirmasi verifikasi (DEC-056). */
export const RATE_LIMITS = {
  login: [
    { name: 'login:email-ip', limit: 5, windowMs: 15 * MINUTE_MS, track: byEmailAndIp },
    { name: 'login:ip', limit: 50, windowMs: 15 * MINUTE_MS, track: byIp },
  ],
  register: [
    { name: 'register:ip', limit: 5, windowMs: HOUR_MS, track: byIp },
    { name: 'register:email', limit: 3, windowMs: HOUR_MS, track: byEmail },
  ],
  confirmVerification: [
    { name: 'confirm-verification:token', limit: 5, windowMs: 15 * MINUTE_MS, track: byToken },
  ],
  resendVerification: [
    { name: 'resend-verification:email', limit: 3, windowMs: HOUR_MS, track: byEmail },
    { name: 'resend-verification:ip', limit: 10, windowMs: HOUR_MS, track: byIp },
  ],
  forgotPassword: [
    { name: 'forgot-password:email', limit: 3, windowMs: HOUR_MS, track: byEmail },
    { name: 'forgot-password:ip', limit: 10, windowMs: HOUR_MS, track: byIp },
  ],
  changePassword: [
    { name: 'change-password:user', limit: 5, windowMs: 15 * MINUTE_MS, track: byUser },
  ],
} as const satisfies Record<string, readonly RateLimitRule[]>;

/** Berlaku untuk setiap request yang sudah terautentikasi, di samping batas endpoint (IB-14). */
export const AUTHENTICATED_RATE_LIMIT: RateLimitRule = {
  name: 'authenticated:user',
  limit: 300,
  windowMs: MINUTE_MS,
  track: byUser,
};

/** Memasang batas rate limit tambahan pada endpoint. */
export function RateLimit(rules: readonly RateLimitRule[]): CustomDecorator {
  return SetMetadata(RATE_LIMIT_RULES, rules);
}
