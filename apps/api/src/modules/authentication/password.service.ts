import { Injectable } from '@nestjs/common';
import { EmailService } from '../../common/email/email.service.js';
import { ApiException } from '../../common/errors/api.exception.js';
import {
  generateToken,
  hashToken,
  hoursFrom,
  PASSWORD_RESET_TOKEN_TTL_HOURS,
} from './auth-token.js';
import { AuthenticationRepository } from './authentication.repository.js';
import { hashPassword, passwordPolicyViolation, verifyPassword } from './password.js';
import type { AuthContext } from './session-auth.js';

function fieldError(field: string, message: string): ApiException {
  return new ApiException('VALIDATION_ERROR', 'Request validation failed', { [field]: [message] });
}

const INVALID_TOKEN = 'Token is invalid or expired';

/** Lupa, reset, dan ganti password (api-endpoints.md, DEC-035, IB-05, IB-10–12). */
@Injectable()
export class PasswordService {
  constructor(
    private readonly repository: AuthenticationRepository,
    private readonly email: EmailService,
  ) {}

  /**
   * Respons selalu sama bagi klien. Akun yang belum terverifikasi juga boleh reset (DEC-035).
   * Token reset aktif sebelumnya dinonaktifkan (IB-12). Email dikirim setelah commit tanpa
   * ditunggu, agar lama respons tidak mengungkap apakah email terdaftar.
   */
  async forgotPassword(email: string): Promise<void> {
    const user = await this.repository.findUserByEmail(email);
    if (!user) {
      return;
    }

    const now = new Date();
    const { token, tokenHash } = generateToken();
    await this.repository.replaceToken(
      user.id,
      'PASSWORD_RESET',
      { tokenHash, expiresAt: hoursFrom(now, PASSWORD_RESET_TOKEN_TTL_HOURS) },
      now,
    );

    // EmailService tidak pernah melempar; kegagalan dicatat di log (DEC-034).
    void this.email.sendPasswordReset(user.email, {
      displayName: user.displayName,
      token,
      validHours: PASSWORD_RESET_TOKEN_TTL_HOURS,
    });
  }

  /**
   * Mengganti password dan mencabut seluruh session secara atomik; email yang belum terverifikasi
   * ikut terverifikasi karena reset membuktikan kepemilikan email (DEC-035).
   * Token tidak terpakai bila password baru ditolak kebijakan, sehingga pengguna dapat mencoba lagi.
   */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    const tokenHash = hashToken(token);
    const owner = await this.repository.findActiveTokenOwner(
      tokenHash,
      'PASSWORD_RESET',
      new Date(),
    );
    if (!owner) {
      throw fieldError('token', INVALID_TOKEN);
    }
    const violation = passwordPolicyViolation(newPassword, owner.email);
    if (violation) {
      throw fieldError('newPassword', violation);
    }

    const passwordHash = await hashPassword(newPassword);
    // Token bisa terpakai oleh request lain selama hashing; repository memeriksanya ulang secara atomik.
    const reset = await this.repository.resetPassword(tokenHash, passwordHash, new Date());
    if (!reset) {
      throw fieldError('token', INVALID_TOKEN);
    }
  }

  /** Mencabut seluruh session lain dan mempertahankan session saat ini (IB-05). */
  async changePassword(
    auth: AuthContext,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.repository.findUserCredentialsById(auth.userId);
    if (!user) {
      throw new ApiException('UNAUTHENTICATED', 'Authentication required');
    }
    if (!(await verifyPassword(user.passwordHash, currentPassword))) {
      throw fieldError('currentPassword', 'Current password is incorrect');
    }
    const violation = passwordPolicyViolation(newPassword, user.email);
    if (violation) {
      throw fieldError('newPassword', violation);
    }

    const passwordHash = await hashPassword(newPassword);
    await this.repository.changePassword(auth.userId, auth.sessionId, passwordHash, new Date());
  }
}
