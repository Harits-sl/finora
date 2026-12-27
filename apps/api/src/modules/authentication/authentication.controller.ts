import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { isUUID } from 'class-validator';
import type { Request, Response } from 'express';
import { APP_CONFIG, type AppConfig } from '../../common/config/app-config.js';
import { clearCsrfCookie, setCsrfCookie } from '../../common/csrf/csrf-token.js';
import { ApiProblemResponses } from '../../common/errors/api-problem-responses.js';
import { ApiException } from '../../common/errors/api.exception.js';
import { CSRF_SECURITY, SESSION_SECURITY } from '../../common/http/configure-app.js';
import {
  ConfirmEmailVerificationRequest,
  ResendEmailVerificationRequest,
} from './dto/email-verification.request.js';
import { LoginRequest } from './dto/login.request.js';
import {
  ChangePasswordRequest,
  ForgotPasswordRequest,
  ResetPasswordRequest,
} from './dto/password.request.js';
import { PasswordService } from './password.service.js';
import { RATE_LIMITS, RateLimit } from './rate-limit.js';
import { RegisterRequest } from './dto/register.request.js';
import { SessionListEnvelope, SessionResponse } from './dto/session.response.js';
import { UserEnvelope, UserResponse } from './dto/user.response.js';
import { RegistrationService } from './registration.service.js';
import { type AuthContext, CurrentAuth, Public } from './session-auth.js';
import { clearSessionCookie, readSessionToken, setSessionCookie } from './session-cookie.js';
import { SessionService } from './session.service.js';

/** HTTP concerns saja; aturan bisnis berada di service (IB-20). */
@ApiTags('Authentication')
@Controller('auth')
export class AuthenticationController {
  constructor(
    private readonly registration: RegistrationService,
    private readonly sessions: SessionService,
    private readonly passwords: PasswordService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Public()
  @Post('register')
  @ApiProblemResponses('VALIDATION_ERROR', 'CSRF_INVALID', 'RATE_LIMITED')
  @RateLimit(RATE_LIMITS.register)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Selalu 204, terdaftar atau tidak (DEC-049)' })
  register(@Body() body: RegisterRequest): Promise<void> {
    return this.registration.register(body);
  }

  @Public()
  @Post('email-verification/confirm')
  @ApiProblemResponses('VALIDATION_ERROR', 'CSRF_INVALID', 'RATE_LIMITED')
  @RateLimit(RATE_LIMITS.confirmVerification)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Email terverifikasi; tidak membuat session (DEC-035)' })
  confirmEmailVerification(@Body() body: ConfirmEmailVerificationRequest): Promise<void> {
    return this.registration.confirmEmail(body.token, body.password);
  }

  @Public()
  @Post('email-verification/resend')
  @ApiProblemResponses('VALIDATION_ERROR', 'CSRF_INVALID', 'RATE_LIMITED')
  @RateLimit(RATE_LIMITS.resendVerification)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Respons generik, terdaftar atau tidak (DEC-035)' })
  resendEmailVerification(@Body() body: ResendEmailVerificationRequest): Promise<void> {
    return this.registration.resendVerification(body.email);
  }

  @Public()
  @Post('login')
  @ApiProblemResponses('VALIDATION_ERROR', 'UNAUTHENTICATED', 'CSRF_INVALID', 'RATE_LIMITED')
  @RateLimit(RATE_LIMITS.login)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: UserEnvelope, description: 'Session baru dibuat; cookie session diset' })
  async login(
    @Body() body: LoginRequest,
    @Headers('user-agent') userAgent: string | undefined,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UserEnvelope> {
    const result = await this.sessions.login(
      body.email,
      body.password,
      userAgent,
      readSessionToken(request, this.config),
    );
    setSessionCookie(response, this.config, result.token, result.expiresAt);
    setCsrfCookie(response, this.config, result.sessionId, result.expiresAt);
    return { data: UserResponse.from(result.user) };
  }

  /** Publik agar idempoten: tanpa session yang valid tetap `204` dan cookie dihapus. */
  @Public()
  @Post('logout')
  @ApiProblemResponses('CSRF_INVALID')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Session perangkat ini dicabut; idempoten' })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.sessions.logout(readSessionToken(request, this.config));
    clearSessionCookie(response, this.config);
    clearCsrfCookie(response, this.config);
  }

  @Public()
  @Post('password/forgot')
  @ApiProblemResponses('VALIDATION_ERROR', 'CSRF_INVALID', 'RATE_LIMITED')
  @RateLimit(RATE_LIMITS.forgotPassword)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Respons generik, terdaftar atau tidak' })
  forgotPassword(@Body() body: ForgotPasswordRequest): void {
    this.passwords.forgotPassword(body.email);
  }

  @Public()
  @Post('password/reset')
  @ApiProblemResponses('VALIDATION_ERROR', 'CSRF_INVALID')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Password diganti; seluruh session dicabut' })
  resetPassword(@Body() body: ResetPasswordRequest): Promise<void> {
    return this.passwords.resetPassword(body.token, body.newPassword);
  }

  @Post('password/change')
  // Satu objek = session DAN CSRF; objek terpisah berarti alternatif dalam OpenAPI.
  @ApiSecurity({ [SESSION_SECURITY]: [], [CSRF_SECURITY]: [] })
  @ApiProblemResponses('VALIDATION_ERROR', 'UNAUTHENTICATED', 'CSRF_INVALID', 'RATE_LIMITED')
  @RateLimit(RATE_LIMITS.changePassword)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Password diganti; session lain dicabut (IB-05)' })
  changePassword(
    @CurrentAuth() auth: AuthContext,
    @Body() body: ChangePasswordRequest,
  ): Promise<void> {
    return this.passwords.changePassword(auth, body.currentPassword, body.newPassword);
  }

  @Get('me')
  @ApiCookieAuth(SESSION_SECURITY)
  @ApiProblemResponses('UNAUTHENTICATED', 'RATE_LIMITED')
  @ApiOkResponse({ type: UserEnvelope })
  async me(@CurrentAuth() auth: AuthContext): Promise<UserEnvelope> {
    return { data: UserResponse.from(await this.sessions.currentUser(auth)) };
  }

  @Get('sessions')
  @ApiCookieAuth(SESSION_SECURITY)
  @ApiProblemResponses('UNAUTHENTICATED', 'RATE_LIMITED')
  @ApiOkResponse({ type: SessionListEnvelope })
  async listSessions(@CurrentAuth() auth: AuthContext): Promise<SessionListEnvelope> {
    const sessions = await this.sessions.listSessions(auth);
    return { data: sessions.map((session) => SessionResponse.from(session)) };
  }

  @Delete('sessions/:id')
  // Satu objek = session DAN CSRF; objek terpisah berarti alternatif dalam OpenAPI.
  @ApiSecurity({ [SESSION_SECURITY]: [], [CSRF_SECURITY]: [] })
  @ApiProblemResponses('UNAUTHENTICATED', 'CSRF_INVALID', 'NOT_FOUND', 'RATE_LIMITED')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Session dicabut; milik pengguna lain → 404' })
  async revokeSession(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    // ID yang bukan UUID tidak mungkin ada; dijawab sama seperti session yang tidak ditemukan.
    if (!isUUID(id)) {
      throw new ApiException('NOT_FOUND', 'Session not found');
    }
    const { wasCurrent } = await this.sessions.revokeSession(auth, id);
    if (wasCurrent) {
      clearSessionCookie(response, this.config);
      clearCsrfCookie(response, this.config);
    }
  }
}
