import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { EmailModule } from '../../common/email/email.module.js';
import { AuthenticationController } from './authentication.controller.js';
import { AuthenticationRepository } from './authentication.repository.js';
import { CsrfGuard } from './csrf.guard.js';
import { PasswordService } from './password.service.js';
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
    // Secure-by-default: semua endpoint di aplikasi wajib session kecuali `@Public()`.
    // Urutan provider = urutan eksekusi: session lebih dulu, lalu CSRF yang membutuhkan ID session.
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
  ],
})
export class AuthenticationModule {}
