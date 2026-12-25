import { Module } from '@nestjs/common';
import { EmailModule } from '../../common/email/email.module.js';
import { AuthenticationController } from './authentication.controller.js';
import { AuthenticationRepository } from './authentication.repository.js';
import { RegistrationService } from './registration.service.js';

@Module({
  imports: [EmailModule],
  controllers: [AuthenticationController],
  providers: [AuthenticationRepository, RegistrationService],
})
export class AuthenticationModule {}
