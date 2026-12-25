import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { APP_CONFIG, type AppConfig } from '../../common/config/app-config.js';
import { CSRF_HEADER, isValidCsrfToken } from '../../common/csrf/csrf-token.js';
import { ApiException } from '../../common/errors/api.exception.js';
import { type AuthenticatedRequest, IS_PUBLIC } from './session-auth.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Perlindungan CSRF untuk request yang mengubah state (IB-07, IB-08). Berjalan setelah
 * `SessionGuard`, sehingga request non-publik tanpa session sudah ditolak `401` lebih dulu.
 *
 * - Semua endpoint, termasuk publik: header `Origin` wajib sama persis dengan `WEB_ORIGIN`.
 * - Endpoint dengan session: header `X-CSRF-Token` wajib sama dengan HMAC dari ID session aktif.
 *
 * Gagal → `403 CSRF_INVALID`.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (SAFE_METHODS.has(request.method)) {
      return true;
    }

    if (request.headers.origin !== this.config.webOrigin) {
      throw new ApiException('CSRF_INVALID', 'Request origin is not allowed');
    }

    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const header = request.headers[CSRF_HEADER];
    const provided = typeof header === 'string' ? header : undefined;
    if (
      !request.auth ||
      !isValidCsrfToken(provided, request.auth.sessionId, this.config.csrfSecret)
    ) {
      throw new ApiException('CSRF_INVALID', 'CSRF token is missing or invalid');
    }
    return true;
  }
}
