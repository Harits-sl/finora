import {
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
  type CustomDecorator,
} from '@nestjs/common';
import type { Request } from 'express';

/** Identitas dari session terverifikasi; satu-satunya sumber `userId` (api-overview.md). */
export interface AuthContext {
  readonly userId: string;
  readonly sessionId: string;
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthContext;
}

export const IS_PUBLIC = 'finora:isPublic';

/**
 * Menandai endpoint yang boleh diakses tanpa session. Semua endpoint lain wajib session
 * (secure-by-default lewat guard global).
 */
export function Public(): CustomDecorator {
  return SetMetadata(IS_PUBLIC, true);
}

/** Mengambil `AuthContext` yang dipasang `SessionGuard`; hanya untuk endpoint non-publik. */
export const CurrentAuth = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
  if (!request.auth) {
    throw new Error('CurrentAuth used on a route without an authenticated session');
  }
  return request.auth;
});
