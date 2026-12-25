// Pemberitahuan di halaman login setelah alur lain selesai (`/login?notice=...`).
// Modul biasa (bukan 'use client'): server component yang mengimpor konstanta dari modul
// 'use client' hanya menerima client reference, bukan nilainya.

export const VERIFIED_NOTICE = 'verified';
export const RESET_NOTICE = 'password-reset';

export const LOGIN_NOTICES: Readonly<Record<string, string>> = {
  [VERIFIED_NOTICE]: 'Email berhasil diverifikasi. Silakan masuk.',
  [RESET_NOTICE]:
    'Password berhasil diganti dan semua perangkat telah dikeluarkan. Silakan masuk dengan password baru.',
};

export function loginNotice(value: string | string[] | undefined): string | undefined {
  return typeof value === 'string' && Object.hasOwn(LOGIN_NOTICES, value)
    ? LOGIN_NOTICES[value]
    : undefined;
}
