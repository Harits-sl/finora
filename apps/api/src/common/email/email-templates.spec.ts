import { describe, expect, it } from 'vitest';
import { accountExistsEmail, passwordResetEmail, verificationEmail } from './email-templates.js';

const webOrigin = 'https://finora.example.com';

describe('template email', () => {
  it('verifikasi: tautan membawa token di fragment (DEC-050) dan menyebut masa berlaku', () => {
    const email = verificationEmail({
      webOrigin,
      displayName: 'Budi',
      token: 'abc_DEF-123',
      validHours: 24,
    });
    const link = 'https://finora.example.com/verify-email#token=abc_DEF-123';
    expect(email.subject).toBe('Verifikasi email akun FINORA Anda');
    expect(email.text).toContain(link);
    expect(email.html).toContain(`href="${link}"`);
    expect(email.text).toContain('berlaku 24 jam');
    expect(email.text).not.toContain('?token=');
  });

  it('reset password: tautan reset-password dan pemberitahuan pencabutan session', () => {
    const email = passwordResetEmail({
      webOrigin,
      displayName: 'Budi',
      token: 't0k',
      validHours: 1,
    });
    expect(email.text).toContain('https://finora.example.com/reset-password#token=t0k');
    expect(email.text).toContain('berlaku 1 jam');
    expect(email.text).toContain('seluruh session aktif Anda akan dicabut');
  });

  it('akun sudah ada: mengarahkan ke login dan lupa password tanpa token (DEC-049)', () => {
    const email = accountExistsEmail({ webOrigin, displayName: 'Budi' });
    expect(email.text).toContain('https://finora.example.com/login');
    expect(email.text).toContain('https://finora.example.com/forgot-password');
    expect(email.text).not.toContain('token');
  });

  it('meng-escape nama pengguna di versi HTML', () => {
    const email = accountExistsEmail({ webOrigin, displayName: '<script>alert("x")</script>' });
    expect(email.html).not.toContain('<script>');
    expect(email.html).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
    expect(email.text).toContain('Halo <script>alert("x")</script>,');
  });
});
