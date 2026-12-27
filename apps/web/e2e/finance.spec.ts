import { expect, test, type Page } from '@playwright/test';
import { signUpAndLogin } from './user';

// Alur finansial inti (DEC-054 tahap 3.10) lewat UI, melawan API dan database nyata. Saldo
// diperiksa di halaman Rekening setelah setiap operasi yang menggerakkan uang.

const dialog = (page: Page) => page.getByRole('dialog');

async function save(page: Page) {
  await dialog(page).getByRole('button', { name: 'Simpan' }).click();
}

async function addAccount(page: Page, name: string, openingBalance: string) {
  await page.goto('/accounts');
  await page.getByRole('button', { name: 'Tambah rekening' }).click();
  await page.getByLabel('Nama rekening').fill(name);
  await page.getByLabel('Saldo awal').fill(openingBalance);
  await save(page);
  await expect(dialog(page)).toBeHidden();
}

async function fillTransaction(
  page: Page,
  type: 'Pemasukan' | 'Pengeluaran',
  account: string,
  amount: string,
  note: string,
) {
  await page.goto('/transactions');
  await page.getByRole('button', { name: 'Tambah transaksi' }).click();
  await dialog(page).getByLabel('Tipe').selectOption({ label: type });
  await dialog(page).getByLabel('Rekening').selectOption({ label: account });
  await dialog(page).getByLabel('Nominal').fill(amount);
  await dialog(page).getByLabel('Catatan (opsional)').fill(note);
  await save(page);
}

async function expectBalances(page: Page, balances: Record<string, string>, total: string) {
  await page.goto('/accounts');
  for (const [name, balance] of Object.entries(balances)) {
    await expect(page.getByRole('listitem').filter({ hasText: name })).toContainText(balance);
  }
  await expect(page.getByRole('heading', { name: 'Total saldo' }).locator('..')).toContainText(
    total,
  );
}

test('rekening, transaksi, transfer, koreksi, pembatalan, dan isolasi antar pengguna', async ({
  page,
  browser,
}) => {
  await signUpAndLogin(page, 'Pengguna Finansial');

  await addAccount(page, 'BCA Utama', '1.000.000');
  await addAccount(page, 'Dompet', '');
  await expectBalances(page, { 'BCA Utama': 'Rp 1.000.000', Dompet: 'Rp 0' }, 'Rp 1.000.000');
  await page.getByRole('link', { name: 'BCA Utama' }).click();
  await expect(page.getByText('Saldo pembukaan')).toBeVisible();
  const accountUrl = page.url();

  await fillTransaction(page, 'Pemasukan', 'BCA Utama', '500.000', 'Gaji sampingan');
  await expect(dialog(page)).toBeHidden();
  await fillTransaction(page, 'Pengeluaran', 'BCA Utama', '200.000', 'Makan siang');
  await expect(dialog(page)).toBeHidden();
  await expectBalances(page, { 'BCA Utama': 'Rp 1.300.000' }, 'Rp 1.300.000');

  // Saldo tidak boleh negatif.
  await fillTransaction(page, 'Pengeluaran', 'Dompet', '100.000', 'Tidak cukup');
  await expect(dialog(page).getByRole('alert')).toHaveText('Saldo rekening tidak mencukupi.');
  await expectBalances(page, { Dompet: 'Rp 0' }, 'Rp 1.300.000');

  // Transfer memindahkan saldo tanpa mengubah total.
  await page.goto('/transactions/transfers');
  await page.getByRole('button', { name: 'Transfer baru' }).click();
  await dialog(page).getByLabel('Dari rekening').selectOption({ label: 'BCA Utama' });
  await dialog(page).getByLabel('Ke rekening').selectOption({ label: 'Dompet' });
  await dialog(page).getByLabel('Nominal').fill('300.000');
  await save(page);
  await expect(dialog(page)).toBeHidden();
  await expectBalances(page, { 'BCA Utama': 'Rp 1.000.000', Dompet: 'Rp 300.000' }, 'Rp 1.300.000');

  // Koreksi: pengganti pertama ditolak, sehingga hanya reversal yang tercatat.
  await page.goto('/transactions');
  await page.getByRole('link', { name: /Makan siang/ }).click();
  await page.getByRole('button', { name: 'Koreksi' }).click();
  const correctedUrl = page.url();
  await dialog(page).getByLabel('Alasan koreksi').fill('Salah nominal');
  await dialog(page).getByLabel('Nominal').fill('5.000.000');
  await save(page);
  await expect(dialog(page).getByRole('alert')).toContainText(
    'Entri lama sudah dibatalkan, tetapi penggantinya belum tersimpan.',
  );
  await expectBalances(page, { 'BCA Utama': 'Rp 1.200.000' }, 'Rp 1.500.000');

  // Isian bertahan setelah pindah halaman; dilanjutkan tanpa membatalkan dua kali.
  await page.goto(correctedUrl);
  await page.getByRole('button', { name: 'Lanjutkan koreksi' }).click();
  await expect(dialog(page).getByLabel('Nominal')).toHaveValue('5.000.000');
  await dialog(page).getByLabel('Nominal').fill('250.000');
  await save(page);
  await expect(page).not.toHaveURL(correctedUrl);
  await expect(page.getByText('−Rp 250.000')).toBeVisible();
  await expectBalances(page, { 'BCA Utama': 'Rp 950.000' }, 'Rp 1.250.000');

  // Pembatalan transfer membalik kedua sisi.
  await page.goto('/transactions/transfers');
  await page.getByRole('link', { name: /BCA Utama → Dompet/ }).click();
  await page.getByRole('button', { name: 'Batalkan transfer' }).click();
  await dialog(page).getByLabel('Alasan pembatalan').fill('Salah rekening');
  await dialog(page).getByRole('button', { name: 'Ya, batalkan' }).click();
  await expect(page.getByText('Dibatalkan', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Batalkan transfer' })).toBeHidden();
  await expectBalances(page, { 'BCA Utama': 'Rp 1.250.000', Dompet: 'Rp 0' }, 'Rp 1.250.000');

  // Rekening bersaldo nol dapat dihapus; riwayatnya tetap menampilkan nama.
  await page.getByRole('button', { name: 'Hapus Dompet' }).click();
  await dialog(page).getByRole('button', { name: 'Hapus rekening' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(page.getByRole('link', { name: 'Dompet' })).toBeHidden();
  await page.goto('/transactions/transfers');
  await expect(page.getByRole('link', { name: /Dompet \(dihapus\)/ })).toBeVisible();

  // Kategori buatan sendiri, lalu dipakai memfilter riwayat.
  await page.goto('/transactions');
  await page.getByRole('link', { name: 'Kategori' }).click();
  await page.getByRole('button', { name: 'Tambah kategori pengeluaran' }).click();
  await page.getByLabel('Nama kategori').fill('Ngopi');
  await page.getByTitle('Kopi', { exact: true }).click();
  await save(page);
  await expect(page.getByRole('button', { name: 'Ubah Ngopi' })).toBeVisible();
  await page.goto('/transactions');
  await page.getByText('Cari dan filter').click();
  await page.getByLabel('Cari catatan').fill('gaji');
  await page.getByRole('button', { name: 'Terapkan' }).click();
  await expect(page.getByRole('link', { name: /Gaji sampingan/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Makan siang/ })).toHaveCount(0);

  // Pengguna lain tidak dapat melihat data ini.
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await signUpAndLogin(other, 'Pengguna Lain');
  await other.goto(accountUrl);
  await expect(other.getByText('Rekening tidak ditemukan atau sudah dihapus.')).toBeVisible();
  await other.goto(correctedUrl);
  await expect(other.getByText('Transaksi tidak ditemukan.')).toBeVisible();
  await other.goto('/transactions');
  await expect(other.getByText('Belum ada transaksi.')).toBeVisible();
  await otherContext.close();

  // Sidebar ciut diingat setelah halaman dimuat ulang.
  await page.getByRole('button', { name: 'Ciutkan sidebar' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Perluas sidebar' })).toBeVisible();

  // Lebar minimum 360px: menu menjadi drawer dan halaman tidak bergulir horizontal.
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of [
    '/accounts',
    '/transactions',
    '/transactions/transfers',
    '/transactions/categories',
  ]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('status')).toBeHidden();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
  await page.getByRole('button', { name: 'Buka menu' }).click();
  await dialog(page).getByRole('link', { name: 'Rekening' }).click();
  await expect(dialog(page)).toBeHidden();
});
