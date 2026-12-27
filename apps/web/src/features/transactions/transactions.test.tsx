import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TransactionDetail } from './transaction-detail';
import { TransactionsView } from './transactions-view';
import { TransfersView } from './transfers-view';

const router = { replace: vi.fn(), refresh: vi.fn(), push: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/transactions' }));

const fetchMock = vi.fn<typeof fetch>();

const account = (id: string) => ({
  id,
  name: id,
  type: 'BANK',
  currencyCode: 'IDR',
  balance: '100000.0000',
  createdAt: '2026-12-25T00:00:00.000Z',
});
const categories = [
  {
    id: 'food',
    name: 'Makanan',
    type: 'EXPENSE',
    isSystem: true,
    isHidden: false,
    systemKey: 'FOOD_AND_DRINK',
    icon: null,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'other',
    name: 'Lainnya',
    type: 'EXPENSE',
    isSystem: true,
    isHidden: false,
    systemKey: 'OTHER_EXPENSE',
    icon: null,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'other-income',
    name: 'Lainnya',
    type: 'INCOME',
    isSystem: true,
    isHidden: false,
    systemKey: 'OTHER_INCOME',
    icon: null,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
];
let reversal: { id: string; reason: string; createdAt: string } | null = null;
const transaction = () => ({
  id: 't1',
  account: { id: 'BCA', name: 'BCA', isDeleted: false },
  category: { id: 'food', name: 'Makanan', isDeleted: false },
  type: 'EXPENSE',
  amount: '50000.0000',
  currencyCode: 'IDR',
  note: 'Makan siang',
  occurredAt: '2026-12-20T05:30:45.000Z',
  createdAt: '2026-12-20T05:31:00.000Z',
  updatedAt: '2026-12-20T05:31:00.000Z',
  reversal,
});

const meta = { page: 1, pageSize: 25, totalItems: 1, totalPages: 1 };

function problem(status: number, code: string) {
  return new Response(JSON.stringify({ type: 'about:blank', title: 'English', status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  });
}

/** GET dijawab menurut path; request lain mengambil antrean secara berurutan. */
function api(writes: (() => Response)[] = []) {
  fetchMock.mockImplementation((input, init) => {
    const url = input as string;
    if ((init?.method ?? 'GET') !== 'GET') {
      const next = writes.shift();
      return next ? Promise.resolve(next()) : Promise.reject(new Error(`unexpected ${url}`));
    }
    if (url.startsWith('/api/v1/accounts')) {
      return Promise.resolve(Response.json({ data: [account('BCA'), account('Kas')], meta }));
    }
    if (url.startsWith('/api/v1/categories'))
      return Promise.resolve(Response.json({ data: categories }));
    if (url === '/api/v1/transactions/t1') {
      return Promise.resolve(Response.json({ data: transaction() }));
    }
    return Promise.resolve(Response.json({ data: [], meta }));
  });
}

const writes = () =>
  fetchMock.mock.calls
    .filter(([, init]) => (init?.method ?? 'GET') !== 'GET')
    .map(([url, init]) => ({
      url,
      body: JSON.parse(init?.body as string) as Record<string, unknown>,
      key: new Headers(init?.headers).get('Idempotency-Key'),
    }));

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const created = () => Response.json({ data: { ...transaction(), id: 't2' } }, { status: 201 });
const reversed = () => {
  reversal = { id: 'r1', reason: 'Salah nominal', createdAt: '2026-12-21T00:00:00.000Z' };
  return Response.json({ data: reversal }, { status: 201 });
};

beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  fetchMock.mockReset();
  sessionStorage.clear();
  reversal = null;
});

describe('Tambah transaksi', () => {
  it('default "Lainnya" dan tanpa occurredAt bila waktu tidak diubah', async () => {
    api([created]);
    render(<TransactionsView timeZone="Asia/Jakarta" openForm initialAccountId="Kas" />);
    await screen.findByRole('dialog');
    type('Nominal', '12.500');
    click('Simpan');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(writes()[0]?.body).toEqual({
      type: 'EXPENSE',
      accountId: 'Kas',
      categoryId: 'other',
      amount: '12500',
      note: null,
    });
  });

  it('ganti tipe ke pemasukan memilih "Lainnya" pemasukan', async () => {
    api([created]);
    render(<TransactionsView timeZone="Asia/Jakarta" openForm />);
    await screen.findByRole('dialog');
    type('Tipe', 'INCOME');
    type('Nominal', '1000');
    click('Simpan');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(writes()[0]?.body).toMatchObject({ type: 'INCOME', categoryId: 'other-income' });
  });

  it('menolak nominal nol dan tanggal masa depan tanpa request', async () => {
    api();
    render(<TransactionsView timeZone="Asia/Jakarta" openForm />);
    await screen.findByRole('dialog');
    type('Nominal', '0');
    type('Tanggal dan waktu', '2999-01-01T00:00');
    click('Simpan');
    await screen.findByText(/Masukkan nominal lebih dari nol/);
    expect(screen.getByText(/berada di masa depan/)).toBeDefined();
    expect(writes()).toEqual([]);
  });
});

describe('Koreksi transaksi', () => {
  async function openCorrection() {
    render(<TransactionDetail id="t1" timeZone="Asia/Jakarta" />);
    await screen.findByRole('heading', { level: 1, name: 'Pengeluaran' });
    click('Koreksi');
    await screen.findByRole('dialog');
  }

  it('membatalkan lalu membuat pengganti dengan waktu asli', async () => {
    api([reversed, created]);
    await openCorrection();
    type('Alasan koreksi', 'Salah nominal');
    type('Nominal', '45000');
    click('Simpan');
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/transactions/t2'));
    const [first, second] = writes();
    expect(first).toMatchObject({
      url: '/api/v1/transactions/t1/reversal',
      body: { reason: 'Salah nominal' },
    });
    expect(second?.body).toMatchObject({
      amount: '45000',
      categoryId: 'food',
      occurredAt: '2026-12-20T05:30:45.000Z',
    });
    expect(sessionStorage.length).toBe(0);
  });

  it('pengganti gagal: isian bertahan dan dapat dilanjutkan tanpa membatalkan lagi', async () => {
    api([reversed, () => problem(422, 'INSUFFICIENT_BALANCE'), created]);
    await openCorrection();
    type('Alasan koreksi', 'Salah nominal');
    type('Nominal', '900000');
    click('Simpan');
    await screen.findByText(/sudah dibatalkan, tetapi penggantinya belum tersimpan/);

    click('Tutup dialog');
    await screen.findByRole('button', { name: 'Lanjutkan koreksi' });
    click('Lanjutkan koreksi');
    expect(screen.getByLabelText<HTMLInputElement>('Nominal').value).toBe('900000');
    type('Nominal', '45000');
    click('Simpan');
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/transactions/t2'));
    expect(writes().map((w) => w.url)).toEqual([
      '/api/v1/transactions/t1/reversal',
      '/api/v1/transactions',
      '/api/v1/transactions',
    ]);
  });

  it('reversal ditolak: tidak membuat pengganti dan tidak menyimpan isian', async () => {
    api([() => problem(422, 'ACCOUNT_NOT_ACTIVE')]);
    await openCorrection();
    type('Alasan koreksi', 'Salah nominal');
    click('Simpan');
    await screen.findByText(/Rekening terkait sudah dihapus/);
    expect(writes()).toHaveLength(1);
    expect(sessionStorage.length).toBe(0);
  });

  it('dibatalkan di tempat lain dengan alasan berbeda: tidak membuat pengganti', async () => {
    api([
      () => {
        reversal = { id: 'r9', reason: 'Alasan lain', createdAt: '2026-12-21T00:00:00.000Z' };
        return problem(409, 'ALREADY_REVERSED');
      },
    ]);
    await openCorrection();
    type('Alasan koreksi', 'Salah nominal');
    click('Simpan');
    await screen.findByText(/Sudah dibatalkan sebelumnya/);
    expect(writes()).toHaveLength(1);
  });
});

describe('Pembatalan', () => {
  it('wajib beralasan, lalu menandai transaksi dan menghilangkan aksinya', async () => {
    api([reversed]);
    render(<TransactionDetail id="t1" timeZone="Asia/Jakarta" />);
    await screen.findByRole('button', { name: 'Batalkan transaksi' });
    click('Batalkan transaksi');
    click('Ya, batalkan');
    await screen.findByText(/Alasan wajib diisi/);
    expect(writes()).toEqual([]);
    type('Alasan pembatalan', 'Salah nominal');
    click('Ya, batalkan');
    await screen.findByText('Dibatalkan');
    expect(screen.queryByRole('button', { name: /Batalkan|Koreksi|Ubah/ })).toBeNull();
  });
});

describe('Transfer', () => {
  it('menolak rekening tujuan yang sama dan mengirim Idempotency-Key', async () => {
    api([() => Response.json({ data: {} }, { status: 201 })]);
    render(<TransfersView timeZone="Asia/Jakarta" openForm initialFromId="Kas" />);
    await screen.findByRole('dialog');
    type('Ke rekening', 'Kas');
    type('Nominal', '1000');
    click('Simpan');
    await screen.findByText(/harus berbeda/);
    type('Ke rekening', 'BCA');
    click('Simpan');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(writes()).toHaveLength(1);
    expect(writes()[0]?.body).toMatchObject({ fromAccountId: 'Kas', toAccountId: 'BCA' });
    expect(writes()[0]?.key).toBeTruthy();
  });
});
