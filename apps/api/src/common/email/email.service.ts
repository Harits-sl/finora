import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { APP_CONFIG, type AppConfig } from '../config/app-config.js';
import {
  accountExistsEmail,
  type EmailContent,
  passwordResetEmail,
  verificationEmail,
} from './email-templates.js';

/**
 * Pengiriman email lewat SMTP dengan nodemailer (DEC-034).
 *
 * Dipanggil setelah database transaction commit. Kegagalan kirim tidak dilempar: dicatat di log
 * (tanpa alamat penerima maupun isi/token) dan dilaporkan lewat nilai kembalian `false`.
 * Pengguna memulihkannya dengan kirim ulang verifikasi atau meminta reset lagi.
 */
@Injectable()
export class EmailService implements OnModuleDestroy {
  private readonly logger = new Logger(EmailService.name);
  private readonly transporter: Transporter;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    this.transporter = createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      // Produksi tanpa TLS langsung wajib STARTTLS; kredensial dan token tidak boleh lewat teks polos.
      requireTLS: config.nodeEnv === 'production' && !config.smtp.secure,
      ...(config.smtp.auth
        ? { auth: { user: config.smtp.auth.user, pass: config.smtp.auth.password } }
        : {}),
    });
  }

  sendVerification(
    to: string,
    params: { displayName: string; token: string; validHours: number },
  ): Promise<boolean> {
    return this.send(
      'verification',
      to,
      verificationEmail({ webOrigin: this.config.webOrigin, ...params }),
    );
  }

  sendPasswordReset(
    to: string,
    params: { displayName: string; token: string; validHours: number },
  ): Promise<boolean> {
    return this.send(
      'password-reset',
      to,
      passwordResetEmail({ webOrigin: this.config.webOrigin, ...params }),
    );
  }

  sendAccountExists(to: string, params: { displayName: string }): Promise<boolean> {
    return this.send(
      'account-exists',
      to,
      accountExistsEmail({ webOrigin: this.config.webOrigin, ...params }),
    );
  }

  onModuleDestroy(): void {
    this.transporter.close();
  }

  private async send(kind: string, to: string, content: EmailContent): Promise<boolean> {
    try {
      await this.transporter.sendMail({ from: this.config.emailFrom, to, ...content });
      return true;
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'unknown error';
      this.logger.error(`Failed to send ${kind} email: ${reason}`);
      return false;
    }
  }
}
