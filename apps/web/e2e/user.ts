// Membuat pengguna terverifikasi lewat UI dan Mailpit, lalu login. Registrasi dibatasi 5 per jam
// per IP (IB-14), jadi satu kali jalan E2E tidak boleh mendaftarkan lebih banyak dari itu.
import { expect, type Page } from '@playwright/test';
import { waitForLink } from './mailpit';

export async function signUpAndLogin(page: Page, name: string): Promise<void> {
  const email = `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
  const password = `e2e-password-${Date.now()}`;

  await page.goto('/register');
  await page.getByLabel('Nama tampilan').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Daftar' }).click();
  await expect(page.getByRole('heading', { name: 'Cek email Anda' })).toBeVisible();

  await page.goto(await waitForLink(email, /http:\/\/localhost:3100\/verify-email#token=[\w-]+/));
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Verifikasi' }).click();
  await expect(page).toHaveURL('/login?notice=verified');

  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Masuk' }).click();
  await expect(page).toHaveURL('/');
}
