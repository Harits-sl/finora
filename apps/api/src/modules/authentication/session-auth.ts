import { Public as AllowAnonymous } from '@nestjs/authentication';
import {
  applyDecorators,
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Request } from 'express';

/** Identitas dari session terverifikasi; satu-satunya sumber `userId` (api-overview.md). */
export interface AuthContext {
  readonly userId: string;
  readonly sessionId: string;
}

/** `user` diisi guard `@nestjs/authentication` dari `SessionAuth`. */
export type AuthenticatedRequest = Request & { user?: AuthContext | null };

export const IS_PUBLIC = 'finora:isPublic';

/**
 * Menandai endpoint yang boleh diakses tanpa session. Semua endpoint lain wajib session
 * (secure-by-default lewat guard global).
 */
export function Public(): MethodDecorator & ClassDecorator {
  return applyDecorators(SetMetadata(IS_PUBLIC, true), AllowAnonymous());
}

/** Mengambil `AuthContext` yang dipasang guard session; hanya untuk endpoint non-publik. */
export const CurrentAuth = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
  if (!request.user) {
    throw new Error('CurrentAuth used on a route without an authenticated session');
  }
  return request.user;
});
