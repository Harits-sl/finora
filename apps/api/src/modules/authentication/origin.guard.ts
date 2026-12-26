import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { APP_CONFIG, type AppConfig } from '../../common/config/app-config.js';
import { ApiException } from '../../common/errors/api.exception.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Semua request yang mengubah state, termasuk endpoint publik: header `Origin` wajib sama persis
 * dengan `WEB_ORIGIN` (IB-08). Berjalan paling awal, sehingga request dari situs lain tidak
 * menyentuh session maupun menghabiskan kuota rate limit pengguna.
 */
@Injectable()
export class OriginGuard implements CanActivate {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (!SAFE_METHODS.has(request.method) && request.headers.origin !== this.config.webOrigin) {
      throw new ApiException('CSRF_INVALID', 'Request origin is not allowed');
    }
    return true;
  }
}
