import {
  AuthenticationGuard,
  AuthenticationModule as NestAuthenticationModule,
} from '@nestjs/authentication';
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerStorageService } from '@nestjs/throttler';
import { APP_CONFIG } from '../../common/config/app-config.js';
import { EmailModule } from '../../common/email/email.module.js';
import { authenticationOptions } from './authentication.options.js';
import { AuthenticationController } from './authentication.controller.js';
import { AuthenticationRepository } from './authentication.repository.js';
import { CsrfGuard } from './csrf.guard.js';
import { EmailVerificationLinks, PasswordResetLinks } from './email-link.handlers.js';
import { OriginGuard } from './origin.guard.js';
import { PasswordService } from './password.service.js';
import { PrismaEmailTokenStore } from './prisma-email-token.store.js';
import { PrismaSessionStore } from './prisma-session.store.js';
import { RateLimitGuard } from './rate-limit.guard.js';
import { RegistrationService } from './registration.service.js';
import { SessionAuth } from './session.provider.js';
import { SessionService } from './session.service.js';

@Module({
  imports: [
    EmailModule,
    NestAuthenticationModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: authenticationOptions,
      // Guard library dipasang di bawah, agar urutannya terhadap guard lain pasti.
      globalGuard: false,
    }),
  ],
  controllers: [AuthenticationController],
  providers: [
    AuthenticationRepository,
    PrismaSessionStore,
    PrismaEmailTokenStore,
    SessionAuth,
    PasswordResetLinks,
    EmailVerificationLinks,
    RegistrationService,
    SessionService,
    PasswordService,
    // Penyimpanan hitungan rate limit in-memory, satu per proses API (IB-13).
    ThrottlerStorageService,
    // Secure-by-default: semua endpoint di aplikasi wajib session kecuali `@Public()`.
    // Urutan provider = urutan eksekusi: Origin, session, token CSRF, lalu rate limit (butuh ID
    // pengguna untuk batas per pengguna).
    { provide: APP_GUARD, useClass: OriginGuard },
    { provide: APP_GUARD, useExisting: AuthenticationGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: RateLimitGuard },
  ],
})
export class AuthenticationModule {}
