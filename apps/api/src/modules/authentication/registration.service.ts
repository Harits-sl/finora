import { Injectable } from '@nestjs/common';
import { ApiException } from '../../common/errors/api.exception.js';
import { EmailService } from '../../common/email/email.service.js';
import {
  EMAIL_VERIFICATION_TOKEN_TTL_HOURS,
  generateToken,
  hashToken,
  hoursFrom,
} from './auth-token.js';
import { AuthenticationRepository, EmailTakenError } from './authentication.repository.js';
import { hashPassword, passwordPolicyViolation } from './password.js';

export interface RegisterInput {
  /** Sudah ternormalisasi oleh DTO (`lower(trim)`). */
  readonly email: string;
  readonly password: string;
  readonly displayName: string;
}

/** Registrasi dan verifikasi email (DEC-035, DEC-049, IB-10 sampai IB-12). */
@Injectable()
export class RegistrationService {
  constructor(
    private readonly repository: AuthenticationRepository,
    private readonly email: EmailService,
  ) {}

  /**
   * Hasil selalu sama bagi klien, baik email baru maupun sudah terdaftar (DEC-049). Kedua jalur
   * melakukan hash Argon2id dan mengirim tepat satu email, agar lama respons tidak membedakannya.
   * Email dikirim setelah database transaction commit (DEC-034).
   */
  async register(input: RegisterInput): Promise<void> {
    const violation = passwordPolicyViolation(input.password, input.email);
    if (violation) {
      throw new ApiException('VALIDATION_ERROR', 'Request validation failed', {
        password: [violation],
      });
    }

    const passwordHash = await hashPassword(input.password);

    const existing = await this.repository.findUserByEmail(input.email);
    if (existing) {
      await this.notifyAccountExists(input.email, existing.displayName);
      return;
    }

    const { token, tokenHash } = generateToken();
    const expiresAt = hoursFrom(new Date(), EMAIL_VERIFICATION_TOKEN_TTL_HOURS);
    try {
      await this.repository.createUserWithToken(
        { email: input.email, displayName: input.displayName, passwordHash },
        'EMAIL_VERIFICATION',
        { tokenHash, expiresAt },
      );
    } catch (error) {
      // Registrasi bersamaan dengan email yang sama: diperlakukan sebagai email terdaftar (DEC-049).
      if (error instanceof EmailTakenError) {
        const winner = await this.repository.findUserByEmail(input.email);
        await this.notifyAccountExists(input.email, winner?.displayName ?? input.displayName);
        return;
      }
      throw error;
    }

    await this.email.sendVerification(input.email, {
      displayName: input.displayName,
      token,
      validHours: EMAIL_VERIFICATION_TOKEN_TTL_HOURS,
    });
  }

  /** Mengisi `email_verified_at`; tidak membuat session (DEC-035). */
  async confirmEmail(token: string): Promise<void> {
    const confirmed = await this.repository.consumeEmailVerificationToken(
      hashToken(token),
      new Date(),
    );
    if (!confirmed) {
      // Pesan generik: tidak membedakan token salah, sudah dipakai, atau kedaluwarsa.
      throw new ApiException('VALIDATION_ERROR', 'Request validation failed', {
        token: ['Token is invalid or expired'],
      });
    }
  }

  /**
   * Kirim ulang verifikasi hanya untuk akun yang ada dan belum terverifikasi; selain itu tidak
   * melakukan apa pun, dengan respons yang sama bagi klien (DEC-035). Email dikirim tanpa ditunggu
   * agar lama respons tidak mengungkap apakah email terdaftar.
   */
  async resendVerification(email: string): Promise<void> {
    const user = await this.repository.findUserByEmail(email);
    if (!user || user.emailVerifiedAt) {
      return;
    }

    const now = new Date();
    const { token, tokenHash } = generateToken();
    const expiresAt = hoursFrom(now, EMAIL_VERIFICATION_TOKEN_TTL_HOURS);
    await this.repository.replaceToken(
      user.id,
      'EMAIL_VERIFICATION',
      { tokenHash, expiresAt },
      now,
    );

    // EmailService tidak pernah melempar; kegagalan dicatat di log (DEC-034).
    void this.email.sendVerification(user.email, {
      displayName: user.displayName,
      token,
      validHours: EMAIL_VERIFICATION_TOKEN_TTL_HOURS,
    });
  }

  private async notifyAccountExists(email: string, displayName: string): Promise<void> {
    await this.email.sendAccountExists(email, { displayName });
  }
}
