import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from '@/features/app-shell/app-shell';
import { deviceLabel } from './session-display';
import { SecuritySettings } from './security-settings';

const router = { replace: vi.fn(), refresh: vi.fn(), push: vi.fn() };
let pathname = '/';
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => pathname }));

const fetchMock = vi.fn<typeof fetch>();

const CHROME_WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const SAFARI_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

const SESSIONS = [
  {
    id: 'session-current',
    userAgent: CHROME_WINDOWS,
    createdAt: '2026-12-25T00:00:00.000Z',
    lastActivityAt: '2026-12-25T05:30:00.000Z',
    isCurrent: true,
  },
  {
    id: 'session-phone',
    userAgent: SAFARI_IPHONE,
    createdAt: '2026-12-20T10:00:00.000Z',
    lastActivityAt: '2026-12-24T12:00:00.000Z',
    isCurrent: false,
  },
];

function noContent() {
  return new Response(null, { status: 204 });
}

function problem(status: number, code: string, errors?: Record<string, string[]>) {
  return new Response(
    JSON.stringify({ type: 'about:blank', title: 'English', status, code, errors }),
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

/** Router fetch sederhana: GET /auth/sessions selalu dari `sessions`, sisanya dari antrean. */
function apiRoutes(sessions: () => unknown[], queue: Response[] = []) {
  fetchMock.mockImplementation((url, init) => {
    if (url === '/api/v1/auth/sessions' && (init?.method ?? 'GET') === 'GET') {
      return Promise.resolve(Response.json({ data: sessions() }));
    }
    const next = queue.shift();
    return next ? Promise.resolve(next) : Promise.reject(new Error(`unexpected ${url as string}`));
  });
}

function calls(method: string, url: string) {
  return fetchMock.mock.calls.filter(
    ([callUrl, init]) => callUrl === url && (init?.method ?? 'GET') === method,
  );
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function fieldError(label: string) {
  const input = screen.getByLabelText(label);
  expect(input.getAttribute('aria-invalid')).toBe('true');
  return (input.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ');
}

function renderSettings() {
  render(<SecuritySettings email="budi@example.com" timeZone="Asia/Jakarta" />);
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  router.replace.mockReset();
  router.refresh.mockReset();
  pathname = '/';
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('App header', () => {
  it('menandai menu halaman aktif dan menampilkan nama pengguna', () => {
    pathname = '/settings/security';
    render(<AppShell displayName="Budi">{null}</AppShell>);

    const nav = screen.getByRole('navigation', { name: 'Navigasi utama' });
    expect(
      within(nav).getByRole('link', { name: 'Keamanan akun' }).getAttribute('aria-current'),
    ).toBe('page');
    expect(
      within(nav).getByRole('link', { name: 'Beranda' }).getAttribute('aria-current'),
    ).toBeNull();
    expect(screen.getByText('Budi')).toBeDefined();
  });

  it('Keluar memanggil logout dengan token CSRF lalu kembali ke /login', async () => {
    document.cookie = 'finora_csrf=tok; path=/';
    fetchMock.mockResolvedValue(noContent());
    render(<AppShell displayName="Budi">{null}</AppShell>);
    fireEvent.click(screen.getByRole('button', { name: 'Keluar' }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login'));
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/v1/auth/logout');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('X-CSRF-Token')).toBe('tok');
    document.cookie = 'finora_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  });

  it('logout gagal karena jaringan tetap di halaman dan menampilkan pesan', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    render(<AppShell displayName="Budi">{null}</AppShell>);
    fireEvent.click(screen.getByRole('button', { name: 'Keluar' }));

    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      'Tidak dapat terhubung ke server. Periksa koneksi Anda lalu coba lagi.',
    );
    expect(router.replace).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Keluar' })).toHaveProperty('disabled', false);
  });
});

describe('Daftar session', () => {
  it('menampilkan perangkat, waktu dalam timezone pengguna, dan menandai perangkat ini', async () => {
    apiRoutes(() => SESSIONS);
    renderSettings();

    const items = await screen.findAllByRole('listitem');
    expect(items).toHaveLength(2);
    const [current, phone] = items as [HTMLElement, HTMLElement];
    expect(within(current).getByText('Chrome di Windows')).toBeDefined();
    expect(within(current).getByText('Perangkat ini')).toBeDefined();
    // 00:00 UTC = 07.00 WIB (Asia/Jakarta, DEC-037).
    expect(current.textContent).toContain('07.00');
    expect(within(current).queryByRole('button', { name: /Keluarkan/ })).toBeNull();
    expect(within(phone).getByText('Safari di iOS')).toBeDefined();
    expect(within(phone).getByRole('button', { name: 'Keluarkan Safari di iOS' })).toBeDefined();
  });

  it('mengeluarkan perangkat lain lewat DELETE lalu menghapusnya dari daftar', async () => {
    apiRoutes(() => SESSIONS, [noContent()]);
    renderSettings();
    fireEvent.click(await screen.findByRole('button', { name: 'Keluarkan Safari di iOS' }));

    await waitFor(() => expect(screen.queryByText('Safari di iOS')).toBeNull());
    expect(calls('DELETE', '/api/v1/auth/sessions/session-phone')).toHaveLength(1);
    expect(screen.getByText('Chrome di Windows')).toBeDefined();
  });

  it('session yang sudah tidak aktif (404) ikut dihapus dari daftar', async () => {
    apiRoutes(() => SESSIONS, [problem(404, 'NOT_FOUND')]);
    renderSettings();
    fireEvent.click(await screen.findByRole('button', { name: 'Keluarkan Safari di iOS' }));

    await waitFor(() => expect(screen.queryByText('Safari di iOS')).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('gagal mengeluarkan karena gangguan menampilkan pesan dan perangkat tetap di daftar', async () => {
    apiRoutes(() => SESSIONS, [problem(500, 'INTERNAL_ERROR')]);
    renderSettings();
    fireEvent.click(await screen.findByRole('button', { name: 'Keluarkan Safari di iOS' }));

    expect(await screen.findByText(/Terjadi kesalahan/)).toBeDefined();
    expect(screen.getByText('Safari di iOS')).toBeDefined();
  });

  it('gagal memuat menampilkan pesan dan dapat dimuat ulang', async () => {
    let fail = true;
    fetchMock.mockImplementation(() =>
      fail
        ? Promise.reject(new TypeError('Failed to fetch'))
        : Promise.resolve(Response.json({ data: SESSIONS })),
    );
    renderSettings();

    expect(await screen.findByText(/Tidak dapat terhubung ke server/)).toBeDefined();
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Muat ulang' }));

    expect(await screen.findByText('Chrome di Windows')).toBeDefined();
  });

  it('session berakhir (401) saat memuat mengarahkan ke /login', async () => {
    fetchMock.mockResolvedValue(problem(401, 'UNAUTHENTICATED'));
    renderSettings();

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login'));
  });
});

describe('Ganti password', () => {
  it('validasi cepat: password saat ini wajib, password baru mengikuti kebijakan', async () => {
    apiRoutes(() => SESSIONS);
    renderSettings();
    await screen.findByText('Chrome di Windows');
    type('Password baru', 'Budi@Example.com');
    fireEvent.click(screen.getByRole('button', { name: 'Ganti password' }));

    expect(fieldError('Password saat ini')).toContain('Password saat ini wajib diisi.');
    expect(fieldError('Password baru')).toContain('Password tidak boleh sama dengan email.');
    expect(calls('POST', '/api/v1/auth/password/change')).toHaveLength(0);
  });

  it('berhasil: mengirim kedua password, mengosongkan form, dan memuat ulang daftar session', async () => {
    let sessions = SESSIONS;
    apiRoutes(() => sessions, [noContent()]);
    renderSettings();
    await screen.findByText('Safari di iOS');
    type('Password saat ini', 'password-lama-panjang');
    type('Password baru', 'password-baru-panjang');
    sessions = SESSIONS.filter((session) => session.isCurrent);
    fireEvent.click(screen.getByRole('button', { name: 'Ganti password' }));

    expect(await screen.findByText(/Password berhasil diganti/)).toBeDefined();
    const [change] = calls('POST', '/api/v1/auth/password/change');
    expect(JSON.parse(change?.[1]?.body as string)).toEqual({
      currentPassword: 'password-lama-panjang',
      newPassword: 'password-baru-panjang',
    });
    expect(screen.getByLabelText('Password saat ini')).toHaveProperty('value', '');
    expect(screen.getByLabelText('Password baru')).toHaveProperty('value', '');
    // Session lain dicabut server; daftar dimuat ulang.
    await waitFor(() => expect(screen.queryByText('Safari di iOS')).toBeNull());
    expect(calls('GET', '/api/v1/auth/sessions')).toHaveLength(2);
  });

  it('password saat ini salah tampil di field-nya dalam bahasa Indonesia', async () => {
    apiRoutes(
      () => SESSIONS,
      [problem(400, 'VALIDATION_ERROR', { currentPassword: ['Current password is incorrect'] })],
    );
    renderSettings();
    await screen.findByText('Chrome di Windows');
    type('Password saat ini', 'salah-tapi-panjang');
    type('Password baru', 'password-baru-panjang');
    fireEvent.click(screen.getByRole('button', { name: 'Ganti password' }));

    await waitFor(() =>
      expect(fieldError('Password saat ini')).toContain('Password saat ini salah.'),
    );
    expect(screen.queryByText(/incorrect/)).toBeNull();
    expect(screen.queryByText(/Password berhasil diganti/)).toBeNull();
  });

  it('session berakhir (401) saat ganti password mengarahkan ke /login', async () => {
    apiRoutes(() => SESSIONS, [problem(401, 'UNAUTHENTICATED')]);
    renderSettings();
    await screen.findByText('Chrome di Windows');
    type('Password saat ini', 'password-lama-panjang');
    type('Password baru', 'password-baru-panjang');
    fireEvent.click(screen.getByRole('button', { name: 'Ganti password' }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login'));
  });
});

describe('deviceLabel', () => {
  it.each([
    [CHROME_WINDOWS, 'Chrome di Windows'],
    [SAFARI_IPHONE, 'Safari di iOS'],
    [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0',
      'Edge di Windows',
    ],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0', 'Firefox di Linux'],
    [
      'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
      'Chrome di Android',
    ],
    ['curl/8.5.0', 'Perangkat tidak dikenal'],
    [null, 'Perangkat tidak dikenal'],
  ])('%s → %s', (userAgent, label) => {
    expect(deviceLabel(userAgent)).toBe(label);
  });
});
