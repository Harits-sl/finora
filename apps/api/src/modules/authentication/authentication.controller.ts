import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiNoContentResponse, ApiTags } from '@nestjs/swagger';
import {
  ConfirmEmailVerificationRequest,
  ResendEmailVerificationRequest,
} from './dto/email-verification.request.js';
import { RegisterRequest } from './dto/register.request.js';
import { RegistrationService } from './registration.service.js';

/** HTTP concerns saja; aturan bisnis berada di service (IB-20). */
@ApiTags('Authentication')
@Controller('auth')
export class AuthenticationController {
  constructor(private readonly registration: RegistrationService) {}

  @Post('register')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Selalu 204, terdaftar atau tidak (DEC-049)' })
  register(@Body() body: RegisterRequest): Promise<void> {
    return this.registration.register(body);
  }

  @Post('email-verification/confirm')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Email terverifikasi; tidak membuat session (DEC-035)' })
  confirmEmailVerification(@Body() body: ConfirmEmailVerificationRequest): Promise<void> {
    return this.registration.confirmEmail(body.token);
  }

  @Post('email-verification/resend')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Respons generik, terdaftar atau tidak (DEC-035)' })
  resendEmailVerification(@Body() body: ResendEmailVerificationRequest): Promise<void> {
    return this.registration.resendVerification(body.email);
  }
}
