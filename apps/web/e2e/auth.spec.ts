import { expect, test } from '@playwright/test';
import { waitForLink } from './mailpit';

// Alur utama Authentication (DEC-052 tahap 2.12): registrasi → Mailpit → verifikasi → login →
// halaman terlindungi → logout. Berjalan di browser sungguhan melawan API dan database nyata.
test('registrasi, verifikasi email, login, dan logout', async ({ page }) => {
  const email = `e2e-${Date.now()}@example.com`;
  const password = `e2e-password-${Date.now()}`;

  // Halaman terlindungi tanpa session diarahkan ke login.
  await page.goto('/settings/security');
  await expect(page).toHaveURL('/login');

  // Registrasi.
  await page.getByRole('link', { name: 'Daftar' }).click();
  await page.getByLabel('Nama tampilan').fill('Pengguna E2E');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Daftar' }).click();
  await expect(page.getByRole('heading', { name: 'Cek email Anda' })).toBeVisible();

  // Login sebelum verifikasi ditolak seperti password salah, dengan tawaran kirim ulang (DEC-055).
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Masuk' }).click();
  await expect(page.getByText('Email atau password salah.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Kirim ulang email verifikasi' })).toBeVisible();
  await expect(page).toHaveURL('/login');

  // Verifikasi lewat tautan di email; token ada di fragment (DEC-050).
  const link = await waitForLink(email, /http:\/\/localhost:3100\/verify-email#token=[\w-]+/);
  await page.goto(link);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Verifikasi' }).click();
  await expect(page).toHaveURL('/login?notice=verified');
  await expect(page.getByText('Email berhasil diverifikasi. Silakan masuk.')).toBeVisible();

  // Tautan yang sama tidak bisa dipakai lagi.
  await page.goto(link);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Verifikasi' }).click();
  await expect(page.getByText('Tautan tidak valid atau sudah kedaluwarsa.')).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');

  // Login.
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Masuk' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Halo, Pengguna E2E' })).toBeVisible();

  // Halaman keamanan akun menampilkan session perangkat ini.
  await page.getByRole('link', { name: 'Keamanan akun' }).click();
  await expect(page).toHaveURL('/settings/security');
  await expect(page.getByText('Perangkat ini', { exact: true })).toBeVisible();

  // Logout mencabut session; halaman terlindungi kembali diarahkan ke login.
  await page.getByRole('button', { name: 'Keluar' }).click();
  await expect(page).toHaveURL('/login');
  await page.goto('/');
  await expect(page).toHaveURL('/login');
});
