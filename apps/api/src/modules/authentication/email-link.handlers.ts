import { AsyncLocalStorage } from 'node:async_hooks';
import {
  AuthenticationRegistry,
  EmailVerificationHandler,
  type EmailVerificationLink,
  PasswordResetHandler,
  type PasswordResetAccount,
  type PasswordResetLink,
} from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import { EmailService } from '../../common/email/email.service.js';
import { ApiException } from '../../common/errors/api.exception.js';
import {
  EMAIL_VERIFICATION_TOKEN_TTL_HOURS,
  hashToken,
  PASSWORD_RESET_TOKEN_TTL_HOURS,
} from './auth-token.js';
import { AuthenticationRepository } from './authentication.repository.js';
import { hashPassword, passwordPolicyViolation, verifyPassword } from './password.js';
import { PrismaEmailTokenStore } from './prisma-email-token.store.js';

/** Library menaruh token di query; FINORA menaruhnya di fragment URL (DEC-050). */
function tokenOf(url: string): string {
  const token = new URL(url).searchParams.get('token');
  if (!token) {
    throw new Error('Email link without a token');
  }
  return token;
}

function invalidResetToken(): ApiException {
  return new ApiException('VALIDATION_ERROR', 'Request validation failed', {
    token: ['Token is invalid or expired'],
  });
}

/** Bagian reset password milik FINORA: mencari akun, mengirim tautan, menyimpan password. */
@Injectable()
export class PasswordResetLinks extends PasswordResetHandler {
  /**
   * Hash yang diperiksa tautan, per request. Library tidak meneruskannya ke `updatePassword`,
   * padahal password dapat diganti selagi hash baru dihitung.
   */
  private readonly attempt = new AsyncLocalStorage<{ expectedHash?: string | null }>();

  constructor(
    private readonly repository: AuthenticationRepository,
    private readonly tokens: PrismaEmailTokenStore,
    private readonly email: EmailService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('passwordReset', this);
  }

  async findUser(email: string): Promise<PasswordResetAccount | null> {
    const user = await this.repository.findUserCredentialsByEmail(email);
    return user ? { id: user.id, email: user.email, passwordHash: user.passwordHash } : null;
  }

  async send(link: PasswordResetLink): Promise<void> {
    const token = tokenOf(link.url);
    await this.tokens.supersedeOlder(hashToken(token));
    const user = await this.repository.findUserProfile(link.userId);
    if (user) {
      await this.email.sendPasswordReset(link.email, {
        displayName: user.displayName,
        token,
        validHours: PASSWORD_RESET_TOKEN_TTL_HOURS,
      });
    }
  }

  /** Membungkus satu panggilan `PasswordResetService.reset`. */
  withinReset<T>(reset: () => Promise<T>): Promise<T> {
    return this.attempt.run({}, reset);
  }

  /** `true` selama `PasswordResetService.reset` berjalan di request ini. */
  isResetting(): boolean {
    return this.attempt.getStore() !== undefined;
  }

  /** Dipanggil sebelum hash dan pencabutan session; error di sini mengembalikan tautannya. */
  override validateNewPassword(account: PasswordResetAccount, password: string): void {
    const attempt = this.attempt.getStore();
    if (attempt) {
      attempt.expectedHash = account.passwordHash;
    }
    const violation = passwordPolicyViolation(password, account.email);
    if (violation) {
      throw new ApiException('VALIDATION_ERROR', 'Request validation failed', {
        newPassword: [violation],
      });
    }
  }

  override hashPassword(password: string): Promise<string> {
    return hashPassword(password);
  }

  async updatePassword(userId: string, passwordHash: string): Promise<void> {
    const expectedHash = this.attempt.getStore()?.expectedHash;
    if (
      !expectedHash ||
      !(await this.repository.setPasswordFromReset(userId, expectedHash, passwordHash, new Date()))
    ) {
      throw invalidResetToken();
    }
  }
}

/** Bagian verifikasi email milik FINORA: mengirim tautan dan menandai email terverifikasi. */
@Injectable()
export class EmailVerificationLinks extends EmailVerificationHandler {
  private readonly deliveries = new Map<string, Promise<unknown>>();
  /** Password yang diketik saat konfirmasi; library tidak meneruskannya ke `markVerified`. */
  private readonly confirmation = new AsyncLocalStorage<string>();

  constructor(
    private readonly repository: AuthenticationRepository,
    private readonly tokens: PrismaEmailTokenStore,
    private readonly email: EmailService,
    private readonly resets: PasswordResetLinks,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('emailVerification', this);
  }

  /** Selesai setelah token lama nonaktif; pengiriman email ditunggu lewat `delivered`. */
  async send(link: EmailVerificationLink): Promise<void> {
    const token = tokenOf(link.url);
    await this.tokens.supersedeOlder(hashToken(token));
    const user = await this.repository.findUserProfile(link.userId);
    if (!user) {
      return;
    }
    const delivery: Promise<unknown> = this.email
      .sendVerification(link.email, {
        displayName: user.displayName,
        token,
        validHours: EMAIL_VERIFICATION_TOKEN_TTL_HOURS,
      })
      .finally(() => {
        if (this.deliveries.get(link.userId) === delivery) {
          this.deliveries.delete(link.userId);
        }
      });
    this.deliveries.set(link.userId, delivery);
  }

  /** Menunggu email verifikasi terakhir untuk pengguna ini terkirim. */
  async delivered(userId: string): Promise<void> {
    await this.deliveries.get(userId);
  }

  /** Membungkus satu panggilan `EmailVerificationService.verify`. */
  withPassword<T>(password: string, verify: () => Promise<T>): Promise<T> {
    return this.confirmation.run(password, verify);
  }

  /**
   * Dipanggil library saat konfirmasi verifikasi dan sesudah reset password. Tautan reset sudah
   * membuktikan kepemilikan email (DEC-035); konfirmasi memerlukan password (DEC-056). Error di
   * sini membuat library mengembalikan tautannya, sehingga dapat dicoba lagi.
   */
  async markVerified(userId: string, email: string): Promise<boolean> {
    if (this.resets.isResetting()) {
      return this.repository.markEmailVerified(userId, email, new Date());
    }
    const password = this.confirmation.getStore();
    const user = await this.repository.findUserCredentialsById(userId);
    if (!user) {
      return false;
    }
    if (password === undefined || !(await verifyPassword(user.passwordHash, password))) {
      throw new ApiException('VALIDATION_ERROR', 'Request validation failed', {
        password: ['Password is incorrect'],
      });
    }
    return this.repository.markEmailVerified(userId, email, new Date());
  }
}
