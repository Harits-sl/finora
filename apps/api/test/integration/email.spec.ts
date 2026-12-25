import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { EmailService } from '../../src/common/email/email.service.js';
import { testConfig } from '../support/test-config.js';
import { countEmails, waitForEmail } from './support/mailpit.js';

// Pengiriman email nyata lewat SMTP ke Mailpit (DEC-034).

function recipient(): string {
  return `user-${randomUUID()}@example.test`;
}

describe('EmailService dengan Mailpit', () => {
  it('mengirim email verifikasi dengan pengirim dan tautan yang benar', async () => {
    const service = new EmailService(testConfig());
    const to = recipient();
    try {
      const sent = await service.sendVerification(to, {
        displayName: 'Budi',
        token: 'token-verifikasi',
        validHours: 24,
      });
      expect(sent).toBe(true);
      const email = await waitForEmail(to);
      expect(email.Subject).toBe('Verifikasi email akun FINORA Anda');
      expect(email.From).toEqual({ Address: 'no-reply@finora.test', Name: 'FINORA' });
      expect(email.To.map((address) => address.Address)).toEqual([to]);
      expect(email.Text).toContain('http://localhost:3000/verify-email#token=token-verifikasi');
      expect(email.HTML).toContain(
        'href="http://localhost:3000/verify-email#token=token-verifikasi"',
      );
    } finally {
      service.onModuleDestroy();
    }
  });

  it('mengirim email reset password dan pemberitahuan akun sudah ada', async () => {
    const service = new EmailService(testConfig());
    const resetTo = recipient();
    const existsTo = recipient();
    try {
      await service.sendPasswordReset(resetTo, { displayName: 'Budi', token: 'r', validHours: 1 });
      await service.sendAccountExists(existsTo, { displayName: 'Budi' });
      expect((await waitForEmail(resetTo)).Subject).toBe('Reset password akun FINORA Anda');
      expect((await waitForEmail(existsTo)).Subject).toBe(
        'Percobaan pendaftaran dengan email Anda',
      );
    } finally {
      service.onModuleDestroy();
    }
  });

  it('kegagalan SMTP tidak dilempar: mengembalikan false dan tidak ada email (DEC-034)', async () => {
    // Port 9 (discard) tidak menjalankan server SMTP, sehingga koneksi gagal.
    const service = new EmailService(
      testConfig({ smtp: { host: '127.0.0.1', port: 9, secure: false } }),
    );
    const to = recipient();
    try {
      await expect(
        service.sendVerification(to, { displayName: 'Budi', token: 't', validHours: 24 }),
      ).resolves.toBe(false);
      expect(await countEmails(to)).toBe(0);
    } finally {
      service.onModuleDestroy();
    }
  });
});
