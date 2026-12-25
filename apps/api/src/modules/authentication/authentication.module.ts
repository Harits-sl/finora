import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerStorageService } from '@nestjs/throttler';
import { EmailModule } from '../../common/email/email.module.js';
import { AuthenticationController } from './authentication.controller.js';
import { AuthenticationRepository } from './authentication.repository.js';
import { CsrfGuard } from './csrf.guard.js';
import { PasswordService } from './password.service.js';
import { RateLimitGuard } from './rate-limit.guard.js';
import { RegistrationService } from './registration.service.js';
import { SessionGuard } from './session.guard.js';
import { SessionService } from './session.service.js';

@Module({
  imports: [EmailModule],
  controllers: [AuthenticationController],
  providers: [
    AuthenticationRepository,
    RegistrationService,
    SessionService,
    PasswordService,
    // Penyimpanan hitungan rate limit in-memory, satu per proses API (IB-13).
    ThrottlerStorageService,
    // Secure-by-default: semua endpoint di aplikasi wajib session kecuali `@Public()`.
    // Urutan provider = urutan eksekusi: session lebih dulu, lalu rate limit (butuh ID pengguna
    // untuk batas per pengguna), lalu CSRF yang membutuhkan ID session.
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
  ],
})
export class AuthenticationModule {}
