import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { EmailModule } from '../../common/email/email.module.js';
import { AuthenticationController } from './authentication.controller.js';
import { AuthenticationRepository } from './authentication.repository.js';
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
    // Secure-by-default: semua endpoint di aplikasi wajib session kecuali `@Public()`.
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
})
export class AuthenticationModule {}
