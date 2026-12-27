import { EmailVerificationService } from '@nestjs/authentication';
import { Injectable, Logger } from '@nestjs/common';
import { EmailService } from '../../common/email/email.service.js';
import { ApiException } from '../../common/errors/api.exception.js';
import { AuthenticationRepository, EmailTakenError } from './authentication.repository.js';
import { EmailVerificationLinks } from './email-link.handlers.js';
import { hashPassword, passwordPolicyViolation } from './password.js';

export interface RegisterInput {
  /** Sudah ternormalisasi oleh DTO (`lower(trim)`). */
  readonly email: string;
  readonly password: string;
  readonly displayName: string;
}

/** Registrasi dan verifikasi email (DEC-035, DEC-049, DEC-055). */
@Injectable()
export class RegistrationService {
  private readonly logger = new Logger(RegistrationService.name);

  constructor(
    private readonly repository: AuthenticationRepository,
    private readonly email: EmailService,
    private readonly verification: EmailVerificationService,
    private readonly links: EmailVerificationLinks,
  ) {}

  /**
   * Hasil selalu sama bagi klien, baik email baru maupun sudah terdaftar (DEC-049). Kedua jalur
   * melakukan hash Argon2id dan mengirim tepat satu email, agar lama respons tidak membedakannya.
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

    let user;
    try {
      user = await this.repository.createUser({
        email: input.email,
        displayName: input.displayName,
        passwordHash,
      });
    } catch (error) {
      // Registrasi bersamaan dengan email yang sama: diperlakukan sebagai email terdaftar (DEC-049).
      if (error instanceof EmailTakenError) {
        const winner = await this.repository.findUserByEmail(input.email);
        await this.notifyAccountExists(input.email, winner?.displayName ?? input.displayName);
        return;
      }
      throw error;
    }

    // Bila langkah ini gagal, pengguna memulihkannya dengan kirim ulang verifikasi.
    await this.verification.send({ id: user.id, email: user.email });
    await this.links.delivered(user.id);
  }

  /**
   * Mengisi `email_verified_at`; tidak membuat session (DEC-035). Password pendaftaran wajib cocok,
   * sehingga pemilik email tidak dapat mengaktifkan akun buatan orang lain (DEC-056).
   */
  async confirmEmail(token: string, password: string): Promise<void> {
    if (!(await this.links.withPassword(password, () => this.verification.verify(token)))) {
      // Pesan generik: tidak membedakan token salah, sudah dipakai, atau kedaluwarsa.
      throw new ApiException('VALIDATION_ERROR', 'Request validation failed', {
        token: ['Token is invalid or expired'],
      });
    }
  }

  /**
   * Kirim ulang verifikasi hanya untuk akun yang ada dan belum terverifikasi; selain itu tidak
   * melakukan apa pun, dengan respons yang sama bagi klien (DEC-035). Pembuatan token dan
   * pengiriman email tidak ditunggu agar lama respons tidak mengungkap apakah email terdaftar.
   */
  async resendVerification(email: string): Promise<void> {
    const user = await this.repository.findUserByEmail(email);
    if (!user || user.emailVerifiedAt) {
      return;
    }
    void this.verification.send({ id: user.id, email: user.email }).catch((error: unknown) => {
      this.logger.error(
        'Could not resend the verification link',
        error instanceof Error ? error.stack : error,
      );
    });
  }

  private async notifyAccountExists(email: string, displayName: string): Promise<void> {
    await this.email.sendAccountExists(email, { displayName });
  }
}
