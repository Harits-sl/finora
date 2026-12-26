import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { APP_CONFIG, type AppConfig } from '../../common/config/app-config.js';
import { CSRF_HEADER, isValidCsrfToken } from '../../common/csrf/csrf-token.js';
import { ApiException } from '../../common/errors/api.exception.js';
import { type AuthenticatedRequest, IS_PUBLIC } from './session-auth.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Signed double-submit token (IB-07) untuk request dengan session yang mengubah state: header
 * `X-CSRF-Token` wajib sama dengan HMAC dari ID session aktif. Berjalan setelah guard session;
 * `Origin` sudah diperiksa `OriginGuard`. Gagal → `403 CSRF_INVALID`.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (SAFE_METHODS.has(request.method) || isPublic) {
      return true;
    }

    const header = request.headers[CSRF_HEADER];
    const provided = typeof header === 'string' ? header : undefined;
    if (
      !request.user ||
      !isValidCsrfToken(provided, request.user.sessionId, this.config.csrfSecret)
    ) {
      throw new ApiException('CSRF_INVALID', 'CSRF token is missing or invalid');
    }
    return true;
  }
}
