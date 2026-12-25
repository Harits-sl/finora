// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const requestHeaders = new Headers();
vi.mock('next/headers', () => ({ headers: () => Promise.resolve(requestHeaders) }));

class RedirectSignal extends Error {
  constructor(readonly url: string) {
    super(`redirect ${url}`);
  }
}
const redirect = vi.fn((url: string) => {
  throw new RedirectSignal(url);
});
vi.mock('next/navigation', () => ({ redirect: (url: string) => redirect(url) }));

const { getCurrentUser } = await import('./current-user');
const { ApiError, ApiUnavailableError } = await import('../api');
const { API_INTERNAL_URL } = await import('./config');

const fetchMock = vi.fn<typeof fetch>();
const USER = {
  id: '0190a000-0000-7000-8000-000000000001',
  email: 'budi@example.com',
  displayName: 'Budi',
  isEmailVerified: true,
  timezone: 'Asia/Jakarta',
  createdAt: '2026-12-25T00:00:00.000Z',
};

beforeEach(() => {
  fetchMock.mockReset();
  redirect.mockClear();
  vi.stubGlobal('fetch', fetchMock);
  requestHeaders.delete('cookie');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('getCurrentUser', () => {
  it('meneruskan cookie browser ke GET /auth/me di API_INTERNAL_URL tanpa cache', async () => {
    requestHeaders.set('cookie', 'finora_session=abc; finora_csrf=def');
    fetchMock.mockResolvedValue(Response.json({ data: USER }));

    await expect(getCurrentUser()).resolves.toEqual(USER);

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${API_INTERNAL_URL}/api/v1/auth/me`);
    expect(new Headers(init?.headers).get('Cookie')).toBe('finora_session=abc; finora_csrf=def');
    expect(init?.cache).toBe('no-store');
    expect(redirect).not.toHaveBeenCalled();
  });

  it('tanpa cookie langsung redirect ke /login tanpa memanggil API', async () => {
    await expect(getCurrentUser()).rejects.toBeInstanceOf(RedirectSignal);

    expect(redirect).toHaveBeenCalledWith('/login');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('session tidak valid (401) redirect ke /login', async () => {
    requestHeaders.set('cookie', 'finora_session=kedaluwarsa');
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          type: 'about:blank',
          title: 'Unauthenticated',
          status: 401,
          code: 'UNAUTHENTICATED',
        }),
        { status: 401, headers: { 'Content-Type': 'application/problem+json' } },
      ),
    );

    await expect(getCurrentUser()).rejects.toBeInstanceOf(RedirectSignal);
    expect(redirect).toHaveBeenCalledWith('/login');
  });

  it('error lain dari API tidak dianggap logout, tetapi dilempar ke error boundary', async () => {
    requestHeaders.set('cookie', 'finora_session=abc');
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          type: 'about:blank',
          title: 'Internal',
          status: 500,
          code: 'INTERNAL_ERROR',
        }),
        { status: 500, headers: { 'Content-Type': 'application/problem+json' } },
      ),
    );

    await expect(getCurrentUser()).rejects.toBeInstanceOf(ApiError);
    expect(redirect).not.toHaveBeenCalled();
  });

  it('API tidak dapat dihubungi menjadi ApiUnavailableError', async () => {
    requestHeaders.set('cookie', 'finora_session=abc');
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    await expect(getCurrentUser()).rejects.toBeInstanceOf(ApiUnavailableError);
    expect(redirect).not.toHaveBeenCalled();
  });
});
