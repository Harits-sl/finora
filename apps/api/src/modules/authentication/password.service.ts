import { PasswordResetService } from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import { ApiException } from '../../common/errors/api.exception.js';
import { AuthenticationRepository } from './authentication.repository.js';
import { PasswordResetLinks } from './email-link.handlers.js';
import { hashPassword, passwordPolicyViolation, verifyPassword } from './password.js';
import type { AuthContext } from './session-auth.js';

function fieldError(field: string, message: string): ApiException {
  return new ApiException('VALIDATION_ERROR', 'Request validation failed', { [field]: [message] });
}

/** Lupa, reset, dan ganti password (api-endpoints.md, DEC-035, DEC-055, IB-05). */
@Injectable()
export class PasswordService {
  constructor(
    private readonly repository: AuthenticationRepository,
    private readonly resets: PasswordResetService,
    private readonly links: PasswordResetLinks,
  ) {}

  /**
   * Respons selalu sama bagi klien: pencarian akun dan pengiriman email berjalan setelah method
   * ini selesai. Akun yang belum terverifikasi juga boleh reset (DEC-035).
   */
  forgotPassword(email: string): void {
    this.resets.request(email);
  }

  /**
   * Token terpakai tidak ada lagi; password baru yang ditolak kebijakan mengembalikan tautannya,
   * sehingga pengguna dapat mencoba lagi (`PasswordResetLinks`).
   */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    if (!(await this.links.withinReset(() => this.resets.reset(token, newPassword)))) {
      throw fieldError('token', 'Token is invalid or expired');
    }
  }

  /**
   * Mencabut seluruh session lain dan mempertahankan session saat ini (IB-05). Tautan reset yang
   * masih beredar ikut batal, karena library mengikatnya ke hash password lama.
   */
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

    const result = await this.repository.changePassword(
      auth,
      user.passwordHash,
      await hashPassword(newPassword),
      new Date(),
    );
    if (result === 'SESSION_ENDED') {
      throw new ApiException('UNAUTHENTICATED', 'Authentication required');
    }
    if (result === 'PASSWORD_CHANGED') {
      throw fieldError('currentPassword', 'Current password is incorrect');
    }
  }
}
