// Template email Authentication (DEC-034, DEC-035, DEC-049, DEC-050). Bahasa Indonesia.
// Token selalu dibawa di fragment URL agar tidak terkirim ke server atau tercatat di log (DEC-050).

export interface EmailContent {
  readonly subject: string;
  readonly text: string;
  readonly html: string;
}

export function verificationEmail(params: {
  webOrigin: string;
  displayName: string;
  token: string;
  validHours: number;
}): EmailContent {
  const link = tokenLink(params.webOrigin, 'verify-email', params.token);
  return compose({
    subject: 'Verifikasi email akun FINORA Anda',
    greeting: params.displayName,
    paragraphs: [
      'Terima kasih telah mendaftar di FINORA. Verifikasi email Anda untuk mulai memakai akun.',
      'Anda akan diminta memasukkan password yang dibuat saat mendaftar.',
      `Tautan ini berlaku ${params.validHours} jam dan hanya dapat dipakai sekali.`,
    ],
    action: { label: 'Verifikasi email', href: link },
    footer: 'Jika Anda tidak mendaftar di FINORA, abaikan email ini.',
  });
}

export function passwordResetEmail(params: {
  webOrigin: string;
  displayName: string;
  token: string;
  validHours: number;
}): EmailContent {
  const link = tokenLink(params.webOrigin, 'reset-password', params.token);
  return compose({
    subject: 'Reset password akun FINORA Anda',
    greeting: params.displayName,
    paragraphs: [
      'Kami menerima permintaan untuk mengganti password akun FINORA Anda.',
      `Tautan ini berlaku ${params.validHours} jam dan hanya dapat dipakai sekali. Setelah password diganti, seluruh session aktif Anda akan dicabut.`,
    ],
    action: { label: 'Atur password baru', href: link },
    footer:
      'Jika Anda tidak meminta reset password, abaikan email ini; password Anda tidak berubah.',
  });
}

/** Dikirim saat seseorang mendaftar dengan email yang sudah memiliki akun (DEC-049). */
export function accountExistsEmail(params: {
  webOrigin: string;
  displayName: string;
}): EmailContent {
  return compose({
    subject: 'Percobaan pendaftaran dengan email Anda',
    greeting: params.displayName,
    paragraphs: [
      'Seseorang mencoba mendaftar di FINORA memakai alamat email ini, padahal email ini sudah memiliki akun.',
      `Jika itu Anda, silakan masuk di ${params.webOrigin}/login. Bila lupa password, minta reset password di ${params.webOrigin}/forgot-password.`,
    ],
    action: { label: 'Masuk ke FINORA', href: `${params.webOrigin}/login` },
    footer: 'Jika bukan Anda, abaikan email ini; tidak ada perubahan pada akun Anda.',
  });
}

function tokenLink(webOrigin: string, page: string, token: string): string {
  return `${webOrigin}/${page}#token=${encodeURIComponent(token)}`;
}

function compose(parts: {
  subject: string;
  greeting: string;
  paragraphs: string[];
  action: { label: string; href: string };
  footer: string;
}): EmailContent {
  const text = [
    `Halo ${parts.greeting},`,
    '',
    ...parts.paragraphs.flatMap((paragraph) => [paragraph, '']),
    `${parts.action.label}: ${parts.action.href}`,
    '',
    parts.footer,
    '',
    'FINORA',
  ].join('\n');

  const html = [
    '<!doctype html>',
    '<html lang="id"><body style="font-family: Inter, Arial, sans-serif; color: #1f2937; line-height: 1.5;">',
    `<p>Halo ${escapeHtml(parts.greeting)},</p>`,
    ...parts.paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`),
    `<p><a href="${escapeHtml(parts.action.href)}" style="display: inline-block; padding: 10px 16px; border-radius: 8px; background: #1769D2; color: #ffffff; text-decoration: none;">${escapeHtml(parts.action.label)}</a></p>`,
    `<p style="font-size: 14px;">Jika tombol tidak berfungsi, salin tautan ini ke browser:<br>${escapeHtml(parts.action.href)}</p>`,
    `<p style="font-size: 14px; color: #4b5563;">${escapeHtml(parts.footer)}</p>`,
    '<p>FINORA</p>',
    '</body></html>',
  ].join('\n');

  return { subject: parts.subject, text, html };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
