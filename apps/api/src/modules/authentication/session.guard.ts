import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { APP_CONFIG, type AppConfig } from '../../common/config/app-config.js';
import { ApiException } from '../../common/errors/api.exception.js';
import { type AuthenticatedRequest, IS_PUBLIC } from './session-auth.js';
import { readSessionToken } from './session-cookie.js';
import { SessionService } from './session.service.js';

/**
 * Guard global: setiap endpoint wajib session aktif kecuali ditandai `@Public()`.
 * Session tidak ada, kedaluwarsa, atau dicabut → `401 UNAUTHENTICATED` (DEC-027).
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = readSessionToken(request, this.config);
    const auth = token ? await this.sessions.authenticate(token) : null;
    if (!auth) {
      throw new ApiException('UNAUTHENTICATED', 'Authentication required');
    }
    request.auth = auth;
    return true;
  }
}
