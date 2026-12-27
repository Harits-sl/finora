import { createHash } from 'node:crypto';
import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ThrottlerStorageService } from '@nestjs/throttler';
import type { Response } from 'express';
import { ApiException } from '../../common/errors/api.exception.js';
import { AUTHENTICATED_RATE_LIMIT, RATE_LIMIT_RULES, type RateLimitRule } from './rate-limit.js';
import type { AuthenticatedRequest } from './session-auth.js';

/**
 * Rate limit in-memory (IB-13) memakai penyimpanan `@nestjs/throttler`. Guard terakhir: setelah
 * pemeriksaan `Origin`, session, dan CSRF (DEC-055), agar batas per pengguna dapat memakai
 * `request.user` dan request yang ditolak tidak menghabiskan kuota.
 *
 * Tidak memakai `ThrottlerGuard` bawaan: guard itu menerapkan setiap throttler global ke semua
 * endpoint, sedangkan FINORA membutuhkan aturan per endpoint dengan kunci email, IP, atau
 * pengguna, dan satu aturan umum untuk request terautentikasi.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly storage: ThrottlerStorageService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const routeRules =
      this.reflector.getAllAndOverride<readonly RateLimitRule[] | undefined>(RATE_LIMIT_RULES, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];
    const rules = !request.user ? routeRules : [...routeRules, AUTHENTICATED_RATE_LIMIT];

    for (const rule of rules) {
      const tracker = rule.track(request);
      if (tracker === undefined) {
        continue;
      }
      // Kunci di-hash agar memori proses tidak menyimpan email atau IP mentah.
      const key = createHash('sha256').update(`${rule.name}\n${tracker}`).digest('hex');
      const { isBlocked, timeToBlockExpire } = await this.storage.increment(
        key,
        rule.windowMs,
        rule.limit,
        rule.windowMs,
        rule.name,
      );
      if (isBlocked) {
        context
          .switchToHttp()
          .getResponse<Response>()
          .setHeader('Retry-After', String(Math.max(1, timeToBlockExpire)));
        throw new ApiException('RATE_LIMITED', 'Too many requests, please try again later');
      }
    }
    return true;
  }
}
