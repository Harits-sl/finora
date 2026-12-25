import { createHmac, timingSafeEqual } from 'node:crypto';
import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME } from '@finora/contracts';
import type { CookieOptions, Response } from 'express';
import type { AppConfig } from '../config/app-config.js';

// Signed double-submit token (IB-07): HMAC-SHA256 dari ID session dengan kunci CSRF_SECRET.
// Server tidak menyimpan token; nilainya dihitung ulang dari session aktif setiap request.
export const CSRF_COOKIE = CSRF_COOKIE_NAME;
/** Huruf kecil, karena Node.js menormalkan nama header request. */
export const CSRF_HEADER = CSRF_HEADER_NAME.toLowerCase();

export function csrfTokenFor(sessionId: string, secret: string): string {
  return createHmac('sha256', secret).update(sessionId).digest('base64url');
}

/** Perbandingan waktu-konstan antara header klien dan token untuk session aktif. */
export function isValidCsrfToken(
  provided: string | undefined,
  sessionId: string,
  secret: string,
): boolean {
  if (!provided) {
    return false;
  }
  const expected = Buffer.from(csrfTokenFor(sessionId, secret));
  const actual = Buffer.from(provided);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// Tanpa HttpOnly: JavaScript frontend membaca nilainya untuk header `X-CSRF-Token` (IB-07).
function cookieOptions(config: AppConfig): CookieOptions {
  return {
    httpOnly: false,
    sameSite: 'lax',
    path: '/',
    secure: config.nodeEnv === 'production',
  };
}

/** Dikirim bersama cookie session saat login, dengan masa berlaku yang sama (IB-03, IB-09). */
export function setCsrfCookie(
  response: Response,
  config: AppConfig,
  sessionId: string,
  expires: Date,
): void {
  response.cookie(CSRF_COOKIE, csrfTokenFor(sessionId, config.csrfSecret), {
    ...cookieOptions(config),
    expires,
  });
}

export function clearCsrfCookie(response: Response, config: AppConfig): void {
  response.clearCookie(CSRF_COOKIE, cookieOptions(config));
}
