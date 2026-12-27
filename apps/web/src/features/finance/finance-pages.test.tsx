import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountsView } from '@/features/accounts/accounts-view';
import { AppShell } from '@/features/app-shell/app-shell';
import { CategoriesView } from '@/features/categories/categories-view';

const router = { replace: vi.fn(), refresh: vi.fn(), push: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/accounts/x' }));

const fetchMock = vi.fn<typeof fetch>();

const account = (name: string, balance: string) => ({
  id: name,
  name,
  type: 'BANK',
  currencyCode: 'IDR',
  balance,
  createdAt: '2026-12-25T00:00:00.000Z',
});

const category = (name: string, systemKey: string | null, isHidden = false) => ({
  id: name,
  name,
  type: 'EXPENSE',
  isSystem: systemKey !== null,
  isHidden,
  systemKey,
  icon: null,
  createdAt: '2026-12-25T00:00:00.000Z',
});

const accounts = (items: ReturnType<typeof account>[], total: string) =>
  Response.json({
    data: items,
    meta: {
      page: 1,
      pageSize: 25,
      totalItems: items.length,
      totalPages: 1,
      totals: items.length ? [{ currencyCode: 'IDR', balance: total }] : [],
    },
  });

function problem(status: number, code: string) {
  return new Response(JSON.stringify({ type: 'about:blank', title: 'English', status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  });
}

/** GET selalu dari `read`; request lain mengambil antrean secara berurutan. */
function api(read: () => Response, writes: (Response | Error)[] = []) {
  fetchMock.mockImplementation((url, init) => {
    if ((init?.method ?? 'GET') === 'GET') return Promise.resolve(read());
    const next = writes.shift();
    if (next instanceof Response) return Promise.resolve(next);
    return Promise.reject(next ?? new Error(`unexpected ${url as string}`));
  });
}

const writes = () =>
  fetchMock.mock.calls
    .filter(([, init]) => (init?.method ?? 'GET') !== 'GET')
    .map(([url, init]) => ({
      url,
      method: init?.method,
      body: init?.body ? (JSON.parse(init.body as string) as unknown) : undefined,
      key: new Headers(init?.headers).get('Idempotency-Key'),
    }));

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  fetchMock.mockReset();
});

describe('Halaman Rekening', () => {
  it('menampilkan total dari server, bukan menjumlahkan sendiri', async () => {
    api(() => accounts([account('BCA', '100000.0000')], '750000.0000'));
    render(<AccountsView />);
    const total = (await screen.findByRole('heading', { name: 'Total saldo' })).parentElement;
    expect(total?.textContent).toContain('750.000');
  });

  it('menambah rekening dan memakai Idempotency-Key yang sama saat retry', async () => {
    api(
      () => accounts([], '0'),
      [new TypeError('offline'), Response.json({ data: {} }, { status: 201 })],
    );
    render(<AccountsView />);
    await screen.findByText(/Belum ada rekening/);
    click('Tambah rekening');
    type('Nama rekening', '  Dompet ');
    type('Saldo awal', '1.500,5');
    click('Simpan');
    await screen.findByRole('alert');
    click('Simpan');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const [first, second] = writes();
    expect(first).toMatchObject({
      url: '/api/v1/accounts',
      method: 'POST',
      body: { name: 'Dompet', type: 'BANK', openingBalance: '1500.5' },
    });
    expect(first?.key).toBeTruthy();
    expect(second?.key).toBe(first?.key);
  });

  it('menolak saldo awal yang ambigu tanpa mengirim request', async () => {
    api(() => accounts([], '0'));
    render(<AccountsView />);
    await screen.findByText(/Belum ada rekening/);
    click('Tambah rekening');
    type('Nama rekening', 'Kas');
    type('Saldo awal', '1.5');
    click('Simpan');
    await screen.findByText(/Masukkan angka tidak negatif/);
    expect(writes()).toEqual([]);
  });

  it('rekening bersaldo tidak menawarkan penghapusan', async () => {
    api(() => accounts([account('BCA', '1.0000')], '1.0000'));
    render(<AccountsView />);
    await screen.findByText('BCA');
    click('Hapus BCA');
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Saldo rekening belum nol');
    expect(within(dialog).queryByRole('button', { name: 'Hapus rekening' })).toBeNull();
  });

  it('401 saat memuat mengarahkan ke login', async () => {
    api(() => problem(401, 'UNAUTHENTICATED'));
    render(<AccountsView />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login'));
  });
});

describe('Halaman Kategori', () => {
  const list = () =>
    Response.json({
      data: [
        category('Belanja', 'SHOPPING', true),
        category('Lainnya', 'OTHER_EXPENSE'),
        category('Kopi', null),
      ],
    });

  it('membatasi aksi sesuai jenis kategori', async () => {
    api(list, [new Response(null, { status: 204 })]);
    render(<CategoriesView />);
    await screen.findByText('Kopi');
    expect(screen.queryByRole('button', { name: /Sembunyikan Lainnya/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Hapus Belanja' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Hapus Kopi' })).toBeDefined();
    click('Tampilkan Belanja');
    await waitFor(() =>
      expect(writes()).toMatchObject([
        { url: '/api/v1/categories/Belanja/hidden', method: 'DELETE' },
      ]),
    );
  });

  it('menampilkan nama yang sudah dipakai pada field nama dan mengirim ikon', async () => {
    api(list, [problem(409, 'CATEGORY_NAME_TAKEN')]);
    render(<CategoriesView />);
    await screen.findByText('Kopi');
    click('Tambah kategori pengeluaran');
    type('Nama kategori', 'Kopi');
    fireEvent.click(screen.getByRole('radio', { name: 'Kopi' }));
    click('Simpan');
    await screen.findByText('Nama ini sudah dipakai kategori lain.');
    expect(screen.getByLabelText('Nama kategori').getAttribute('aria-invalid')).toBe('true');
    expect(writes()[0]?.body).toEqual({ name: 'Kopi', icon: 'coffee', type: 'EXPENSE' });
  });
});

describe('App shell', () => {
  it('ciut tersimpan di cookie dan menu tetap punya nama', () => {
    render(<AppShell displayName="Budi">isi</AppShell>);
    click('Ciutkan sidebar');
    expect(document.cookie).toContain('finora_sidebar=1');
    expect(screen.getByRole('link', { name: 'Rekening' }).getAttribute('aria-current')).toBe(
      'page',
    );
    click('Perluas sidebar');
    expect(document.cookie).toContain('finora_sidebar=0');
  });

  it('drawer terbuka dari tombol menu dan tertutup setelah memilih halaman', () => {
    render(<AppShell displayName="Budi">isi</AppShell>);
    click('Buka menu');
    const dialog = screen.getByRole('dialog', { name: 'Menu' });
    const link = within(dialog).getByRole('link', { name: 'Transaksi' });
    link.addEventListener('click', (event) => event.preventDefault());
    fireEvent.click(link);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
