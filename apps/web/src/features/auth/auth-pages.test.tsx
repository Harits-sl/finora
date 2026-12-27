import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage from '@/app/(auth)/login/page';
import { ForgotPasswordForm } from './forgot-password-form';
import { LoginForm } from './login-form';
import { RegisterForm } from './register-form';
import { ResetPasswordForm } from './reset-password-form';
import { VerifyEmail } from './verify-email';

const router = { replace: vi.fn(), refresh: vi.fn(), push: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const fetchMock = vi.fn<typeof fetch>();

function noContent() {
  return new Response(null, { status: 204 });
}

function problem(
  status: number,
  code: string,
  extra: Record<string, unknown> = {},
  headers: Record<string, string> = {},
) {
  return new Response(
    JSON.stringify({ type: 'about:blank', title: 'English title', status, code, ...extra }),
    { status, headers: { 'Content-Type': 'application/problem+json', ...headers } },
  );
}

function validationError(errors: Record<string, string[]>) {
  return problem(400, 'VALIDATION_ERROR', { detail: 'Request validation failed', errors });
}

const USER = {
  id: '0190a000-0000-7000-8000-000000000001',
  email: 'budi@example.com',
  displayName: 'Budi',
  isEmailVerified: true,
  timezone: 'Asia/Jakarta',
  createdAt: '2026-12-25T00:00:00.000Z',
};

function requests() {
  return fetchMock.mock.calls.map(([url, init]) => ({
    url: url as string,
    method: init?.method,
    body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
  }));
}

function type(label: string | RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function submit(name: string | RegExp) {
  fireEvent.click(screen.getByRole('button', { name }));
}

/** Pesan error field harus terhubung ke input lewat `aria-describedby`. */
function fieldError(label: string | RegExp) {
  const input = screen.getByLabelText(label);
  expect(input.getAttribute('aria-invalid')).toBe('true');
  const ids = (input.getAttribute('aria-describedby') ?? '').split(' ');
  return ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ');
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  router.replace.mockReset();
  router.refresh.mockReset();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('Login', () => {
  it('memeriksa isian wajib tanpa memanggil API', () => {
    render(<LoginForm />);
    submit('Masuk');

    expect(fieldError('Email')).toContain('Email wajib diisi.');
    expect(fieldError('Password')).toContain('Password wajib diisi.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('login berhasil mengirim email yang di-trim lalu pindah ke area login', async () => {
    fetchMock.mockResolvedValue(Response.json({ data: USER }));
    render(<LoginForm />);
    type('Email', '  budi@example.com ');
    type('Password', 'rahasia-panjang-sekali');
    submit('Masuk');

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
    expect(requests()).toEqual([
      {
        url: '/api/v1/auth/login',
        method: 'POST',
        body: { email: 'budi@example.com', password: 'rahasia-panjang-sekali' },
      },
    ]);
  });

  it('kredensial salah menampilkan pesan generik berbahasa Indonesia', async () => {
    fetchMock.mockResolvedValue(
      problem(401, 'UNAUTHENTICATED', { detail: 'Invalid email or password' }),
    );
    render(<LoginForm />);
    type('Email', 'budi@example.com');
    type('Password', 'salah');
    submit('Masuk');

    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      'Email atau password salah.',
    );
    expect(screen.queryByText(/Invalid email/)).toBeNull();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('login gagal menawarkan kirim ulang verifikasi (DEC-055)', async () => {
    fetchMock
      .mockResolvedValueOnce(problem(401, 'UNAUTHENTICATED'))
      .mockResolvedValueOnce(noContent());
    render(<LoginForm />);
    type('Email', 'budi@example.com');
    type('Password', 'rahasia-panjang-sekali');
    submit('Masuk');

    expect(await screen.findByText(/Email harus diverifikasi/)).toBeDefined();
    submit('Kirim ulang email verifikasi');

    expect(await screen.findByText(/tautan verifikasi baru telah dikirim/)).toBeDefined();
    expect(requests()[1]).toEqual({
      url: '/api/v1/auth/email-verification/resend',
      method: 'POST',
      body: { email: 'budi@example.com' },
    });
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('login gagal dengan email tidak lengkap tidak menawarkan kirim ulang', async () => {
    fetchMock.mockResolvedValue(problem(401, 'UNAUTHENTICATED'));
    render(<LoginForm />);
    type('Email', 'budi@gmail');
    type('Password', 'rahasia-panjang-sekali');
    submit('Masuk');

    expect((await screen.findByRole('alert')).textContent).toContain('Email atau password salah.');
    expect(screen.queryByText(/Email harus diverifikasi/)).toBeNull();
  });

  it('rate limit menampilkan sisa waktu dari Retry-After', async () => {
    fetchMock.mockResolvedValue(problem(429, 'RATE_LIMITED', {}, { 'Retry-After': '540' }));
    render(<LoginForm />);
    type('Email', 'budi@example.com');
    type('Password', 'x');
    submit('Masuk');

    expect(
      await screen.findByText('Terlalu banyak percobaan. Coba lagi dalam 9 menit.'),
    ).toBeDefined();
  });

  it('server tidak dapat dihubungi menampilkan pesan gangguan', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    render(<LoginForm />);
    type('Email', 'budi@example.com');
    type('Password', 'x');
    submit('Masuk');

    expect(await screen.findByText(/Tidak dapat terhubung ke server/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Masuk' })).toHaveProperty('disabled', false);
  });

  it('halaman login menampilkan pemberitahuan setelah verifikasi email', async () => {
    render(await LoginPage({ searchParams: Promise.resolve({ notice: 'verified' }) }));

    expect(screen.getByRole('status').textContent).toBe(
      'Email berhasil diverifikasi. Silakan masuk.',
    );
  });

  it('nilai notice yang tidak dikenal tidak menampilkan apa pun', async () => {
    render(await LoginPage({ searchParams: Promise.resolve({ notice: '<script>' }) }));

    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('Registrasi', () => {
  it('validasi cepat memakai kebijakan password dan batas dari contracts', () => {
    render(<RegisterForm />);
    type('Nama tampilan', '   ');
    type('Email', 'bukan-email');
    type('Password', 'pendek');
    submit('Daftar');

    expect(fieldError('Nama tampilan')).toContain('Nama tampilan wajib diisi.');
    expect(fieldError('Email')).toContain('Masukkan alamat email yang valid.');
    expect(fieldError('Password')).toContain('Password minimal 12 karakter.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('password tidak boleh sama dengan email', () => {
    render(<RegisterForm />);
    type('Nama tampilan', 'Budi');
    type('Email', 'budi.santoso@example.com');
    type('Password', 'Budi.Santoso@example.com');
    submit('Daftar');

    expect(fieldError('Password')).toContain('Password tidak boleh sama dengan email.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('registrasi diterima menampilkan "Cek email Anda" lalu dapat kirim ulang', async () => {
    fetchMock.mockResolvedValueOnce(noContent()).mockResolvedValueOnce(noContent());
    render(<RegisterForm />);
    type('Nama tampilan', '  Budi  ');
    type('Email', 'budi@example.com');
    type('Password', 'rahasia-panjang-sekali');
    submit('Daftar');

    expect(await screen.findByRole('heading', { level: 1, name: 'Cek email Anda' })).toBeDefined();
    // Judul kartu ikut berganti; form registrasi tidak tampil lagi.
    expect(screen.queryByRole('heading', { name: 'Daftar' })).toBeNull();
    expect(screen.getByText('budi@example.com')).toBeDefined();
    expect(requests()[0]).toEqual({
      url: '/api/v1/auth/register',
      method: 'POST',
      body: { displayName: 'Budi', email: 'budi@example.com', password: 'rahasia-panjang-sekali' },
    });

    submit('Kirim ulang email verifikasi');
    expect(await screen.findByText(/tautan verifikasi baru telah dikirim/)).toBeDefined();
    expect(requests()[1]?.url).toBe('/api/v1/auth/email-verification/resend');
  });

  it('error field dari server tampil di field terkait dalam bahasa Indonesia', async () => {
    fetchMock.mockResolvedValue(validationError({ email: ['email must be an email'] }));
    render(<RegisterForm />);
    type('Nama tampilan', 'Budi');
    type('Email', 'budi@example.com');
    type('Password', 'rahasia-panjang-sekali');
    submit('Daftar');

    await waitFor(() =>
      expect(fieldError('Email')).toContain(
        'Masukkan alamat email yang valid, maksimal 254 karakter.',
      ),
    );
    expect(screen.queryByText(/must be an email/)).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Cek email Anda' })).toBeNull();
  });
});

describe('Verifikasi email', () => {
  async function confirmWith(password: string) {
    await screen.findByLabelText('Password');
    type('Password', password);
    submit('Verifikasi');
  }

  it('meminta password, mengirimnya bersama token, lalu ke login (DEC-056)', async () => {
    window.history.replaceState(null, '', '/verify-email#token=abc_123-XYZ');
    fetchMock.mockResolvedValue(noContent());
    render(
      <StrictMode>
        <VerifyEmail />
      </StrictMode>,
    );

    await screen.findByLabelText('Password');
    // Tautan saja tidak memverifikasi apa pun, dan token sudah hilang dari URL.
    expect(fetchMock).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('');
    expect(window.location.pathname).toBe('/verify-email');
    await confirmWith('rahasia-panjang-sekali');

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login?notice=verified'));
    expect(requests()).toEqual([
      {
        url: '/api/v1/auth/email-verification/confirm',
        method: 'POST',
        body: { token: 'abc_123-XYZ', password: 'rahasia-panjang-sekali' },
      },
    ]);
  });

  it('password salah ditampilkan di field dan form tetap dapat dipakai', async () => {
    window.history.replaceState(null, '', '/verify-email#token=abc');
    fetchMock
      .mockResolvedValueOnce(validationError({ password: ['Password is incorrect'] }))
      .mockResolvedValueOnce(noContent());
    render(<VerifyEmail />);

    await confirmWith('salah');
    await waitFor(() =>
      expect(fieldError('Password')).toContain(
        'Password tidak cocok dengan yang dipakai saat mendaftar.',
      ),
    );
    await confirmWith('benar');

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login?notice=verified'));
  });

  it('token tidak valid atau kedaluwarsa menampilkan satu pesan dan form kirim ulang', async () => {
    window.history.replaceState(null, '', '/verify-email#token=lama');
    fetchMock
      .mockResolvedValueOnce(validationError({ token: ['Invalid or expired token'] }))
      .mockResolvedValueOnce(noContent());
    render(<VerifyEmail />);
    await confirmWith('rahasia-panjang-sekali');

    expect(await screen.findByText('Tautan tidak valid atau sudah kedaluwarsa.')).toBeDefined();
    type('Email', 'budi@example.com');
    submit('Kirim tautan baru');

    expect(await screen.findByText(/tautan verifikasi baru telah dikirim/)).toBeDefined();
    expect(requests()[1]).toEqual({
      url: '/api/v1/auth/email-verification/resend',
      method: 'POST',
      body: { email: 'budi@example.com' },
    });
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('tanpa token tidak memanggil API', async () => {
    window.history.replaceState(null, '', '/verify-email');
    render(<VerifyEmail />);

    expect(await screen.findByText('Tautan tidak valid atau sudah kedaluwarsa.')).toBeDefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('gangguan server dapat dicoba lagi dengan token yang sama', async () => {
    window.history.replaceState(null, '', '/verify-email#token=abc');
    fetchMock
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(noContent());
    render(<VerifyEmail />);

    await confirmWith('rahasia');
    expect(await screen.findByText(/Tidak dapat terhubung ke server/)).toBeDefined();
    submit('Verifikasi');

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login?notice=verified'));
    expect(requests()).toHaveLength(2);
    expect(requests()[1]?.body).toEqual({ token: 'abc', password: 'rahasia' });
  });
});

describe('Lupa password', () => {
  it('menampilkan konfirmasi netral setelah permintaan diterima', async () => {
    fetchMock.mockResolvedValue(noContent());
    render(<ForgotPasswordForm />);
    type('Email', 'Budi@Example.com ');
    submit('Kirim tautan');

    expect(await screen.findByText(/Jika email tersebut terdaftar/)).toBeDefined();
    expect(requests()).toEqual([
      { url: '/api/v1/auth/password/forgot', method: 'POST', body: { email: 'Budi@Example.com' } },
    ]);
  });

  it('email kosong ditolak tanpa memanggil API', () => {
    render(<ForgotPasswordForm />);
    submit('Kirim tautan');

    expect(fieldError('Email')).toContain('Email wajib diisi.');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('Reset password', () => {
  it('tanpa token menampilkan tautan untuk meminta reset baru', async () => {
    window.history.replaceState(null, '', '/reset-password');
    render(<ResetPasswordForm />);

    expect(await screen.findByText('Tautan tidak valid atau sudah kedaluwarsa.')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Minta tautan reset baru' }).getAttribute('href')).toBe(
      '/forgot-password',
    );
  });

  it('memberi tahu bahwa semua perangkat akan dikeluarkan dan memeriksa panjang password', async () => {
    window.history.replaceState(null, '', '/reset-password#token=t1');
    render(<ResetPasswordForm />);

    expect(
      await screen.findByText(/semua perangkat yang sedang masuk akan dikeluarkan/),
    ).toBeDefined();
    expect(window.location.hash).toBe('');
    type('Password baru', 'pendek');
    submit('Simpan password baru');

    expect(fieldError('Password baru')).toContain('Password minimal 12 karakter.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reset berhasil mengirim token dan password lalu ke login', async () => {
    window.history.replaceState(null, '', '/reset-password#token=t1');
    fetchMock.mockResolvedValue(noContent());
    render(<ResetPasswordForm />);
    await screen.findByLabelText('Password baru');
    type('Password baru', 'password-baru-panjang');
    submit('Simpan password baru');

    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith('/login?notice=password-reset'),
    );
    expect(requests()).toEqual([
      {
        url: '/api/v1/auth/password/reset',
        method: 'POST',
        body: { token: 't1', newPassword: 'password-baru-panjang' },
      },
    ]);
  });

  it('password ditolak server tetap di form agar dapat mencoba lagi', async () => {
    window.history.replaceState(null, '', '/reset-password#token=t1');
    fetchMock.mockResolvedValue(
      validationError({ newPassword: ['Password must not be the same as the email'] }),
    );
    render(<ResetPasswordForm />);
    await screen.findByLabelText('Password baru');
    type('Password baru', 'budi@example.com');
    submit('Simpan password baru');

    await waitFor(() => expect(fieldError('Password baru')).toContain('tidak sama dengan email'));
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('token ditolak server menampilkan tautan tidak valid', async () => {
    window.history.replaceState(null, '', '/reset-password#token=lama');
    fetchMock.mockResolvedValue(validationError({ token: ['Invalid or expired token'] }));
    render(<ResetPasswordForm />);
    await screen.findByLabelText('Password baru');
    type('Password baru', 'password-baru-panjang');
    submit('Simpan password baru');

    expect(await screen.findByText('Tautan tidak valid atau sudah kedaluwarsa.')).toBeDefined();
    expect(screen.queryByLabelText('Password baru')).toBeNull();
  });
});
