import type { CookieOptions, Request, Response } from 'express';
import type { AppConfig } from '../../common/config/app-config.js';

// Cookie session (IB-03). Prefix `__Host-` mewajibkan `Secure`, `Path=/`, dan tanpa `Domain`,
// sehingga hanya dipakai di produksi (HTTPS); development dan test memakai HTTP biasa.
const PRODUCTION_NAME = '__Host-finora_session';
const DEVELOPMENT_NAME = 'finora_session';

function isProduction(config: AppConfig): boolean {
  return config.nodeEnv === 'production';
}

export function sessionCookieName(config: AppConfig): string {
  return isProduction(config) ? PRODUCTION_NAME : DEVELOPMENT_NAME;
}

function baseOptions(config: AppConfig): CookieOptions {
  return { httpOnly: true, sameSite: 'lax', path: '/', secure: isProduction(config) };
}

/** Masa berlaku cookie = `absolute_expires_at` session (IB-03). */
export function setSessionCookie(
  response: Response,
  config: AppConfig,
  token: string,
  expires: Date,
): void {
  response.cookie(sessionCookieName(config), token, { ...baseOptions(config), expires });
}

export function clearSessionCookie(response: Response, config: AppConfig): void {
  response.clearCookie(sessionCookieName(config), baseOptions(config));
}

export function readSessionToken(request: Request, config: AppConfig): string | undefined {
  const cookies = request.cookies as Record<string, unknown> | undefined;
  const value = cookies?.[sessionCookieName(config)];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}
