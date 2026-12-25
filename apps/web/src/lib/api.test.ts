import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, ApiUnavailableError, apiRequest } from './api';
import { authApi } from './auth-api';

const fetchMock = vi.fn<typeof fetch>();

function problem(status: number, body: Record<string, unknown>, headers: HeadersInit = {}) {
  return new Response(JSON.stringify({ type: 'about:blank', status, ...body }), {
    status,
    headers: { 'Content-Type': 'application/problem+json; charset=utf-8', ...headers },
  });
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function lastRequest() {
  const [url, init] = fetchMock.mock.lastCall ?? [];
  return { url, init: init ?? {}, headers: new Headers(init?.headers) };
}

function clearCookies() {
  for (const part of document.cookie.split(';')) {
    const name = part.split('=')[0]?.trim();
    if (name) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  }
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  clearCookies();
});

describe('apiRequest', () => {
  it('memanggil path relatif /api/v1 dengan cookie same-origin dan body JSON', async () => {
    fetchMock.mockResolvedValue(json({ data: { ok: true } }));

    const result = await apiRequest('/things', { method: 'POST', body: { name: 'Kas' } });

    const { url, init, headers } = lastRequest();
    expect(url).toBe('/api/v1/things');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('same-origin');
    expect(init.body).toBe('{"name":"Kas"}');
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(result).toEqual({ data: { ok: true } });
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'] as const)(
    'mengirim token dari cookie finora_csrf di header X-CSRF-Token pada %s',
    async (method) => {
      document.cookie = 'other=1; path=/';
      document.cookie = 'finora_csrf=abc-DEF_123; path=/';
      fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

      await apiRequest('/things', { method });

      expect(lastRequest().headers.get('X-CSRF-Token')).toBe('abc-DEF_123');
    },
  );

  it('tidak mengirim token CSRF pada GET', async () => {
    document.cookie = 'finora_csrf=abc; path=/';
    fetchMock.mockResolvedValue(json({ data: [] }));

    await apiRequest('/things');

    const { init, headers } = lastRequest();
    expect(init.method).toBe('GET');
    expect(headers.has('X-CSRF-Token')).toBe(false);
    expect(headers.has('Content-Type')).toBe(false);
    expect(init.body).toBeUndefined();
  });

  it('tanpa cookie CSRF (sebelum login) request tetap dikirim tanpa header', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await apiRequest('/auth/register', { method: 'POST', body: {} });

    expect(lastRequest().headers.has('X-CSRF-Token')).toBe(false);
  });

  it('tidak tertukar dengan cookie yang namanya diawali finora_csrf', async () => {
    document.cookie = 'finora_csrf_old=salah; path=/';
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await apiRequest('/things', { method: 'POST' });

    expect(lastRequest().headers.has('X-CSRF-Token')).toBe(false);
  });

  it('mengembalikan undefined untuk 204', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await expect(apiRequest('/things', { method: 'DELETE' })).resolves.toBeUndefined();
  });

  it('mengubah VALIDATION_ERROR menjadi ApiError dengan error per field', async () => {
    fetchMock.mockResolvedValue(
      problem(400, {
        title: 'Validation Error',
        code: 'VALIDATION_ERROR',
        detail: 'Request validation failed',
        errors: { email: ['Email tidak valid'], password: ['Terlalu pendek'] },
      }),
    );

    const error = await apiRequest('/auth/register', { method: 'POST', body: {} }).catch(
      (e: unknown) => e,
    );

    expect(error).toBeInstanceOf(ApiError);
    const apiError = error as ApiError;
    expect(apiError.status).toBe(400);
    expect(apiError.code).toBe('VALIDATION_ERROR');
    expect(apiError.message).toBe('Request validation failed');
    expect(apiError.fieldErrors).toEqual({
      email: ['Email tidak valid'],
      password: ['Terlalu pendek'],
    });
    expect(apiError.retryAfterSeconds).toBeUndefined();
  });

  it('membaca Retry-After pada RATE_LIMITED', async () => {
    fetchMock.mockResolvedValue(
      problem(429, { title: 'Too Many Requests', code: 'RATE_LIMITED' }, { 'Retry-After': '120' }),
    );

    const error = (await apiRequest('/auth/login', { method: 'POST', body: {} }).catch(
      (e: unknown) => e,
    )) as ApiError;

    expect(error.code).toBe('RATE_LIMITED');
    expect(error.retryAfterSeconds).toBe(120);
    expect(error.fieldErrors).toEqual({});
  });

  it('mengabaikan Retry-After yang bukan detik', async () => {
    fetchMock.mockResolvedValue(
      problem(
        429,
        { title: 'Too Many Requests', code: 'RATE_LIMITED' },
        { 'Retry-After': 'Wed, 21 Oct 2026 07:28:00 GMT' },
      ),
    );

    const error = (await apiRequest('/x').catch((e: unknown) => e)) as ApiError;

    expect(error.retryAfterSeconds).toBeUndefined();
  });

  it('memakai title sebagai pesan bila detail tidak ada', async () => {
    fetchMock.mockResolvedValue(
      problem(401, { title: 'Unauthenticated', code: 'UNAUTHENTICATED' }),
    );

    const error = (await apiRequest('/auth/me').catch((e: unknown) => e)) as ApiError;

    expect(error.code).toBe('UNAUTHENTICATED');
    expect(error.message).toBe('Unauthenticated');
  });

  it('response error yang bukan Problem Details menjadi ApiUnavailableError', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html>Bad Gateway</html>', {
        status: 502,
        headers: { 'Content-Type': 'text/html' },
      }),
    );

    const error = await apiRequest('/auth/me').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiUnavailableError);
    expect((error as ApiUnavailableError).status).toBe(502);
  });

  it('Problem Details dengan code di luar katalog menjadi ApiUnavailableError', async () => {
    fetchMock.mockResolvedValue(problem(418, { title: 'Teapot', code: 'I_AM_A_TEAPOT' }));

    await expect(apiRequest('/x')).rejects.toBeInstanceOf(ApiUnavailableError);
  });

  it('kegagalan jaringan menjadi ApiUnavailableError tanpa status', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    const error = await apiRequest('/auth/me').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiUnavailableError);
    expect((error as ApiUnavailableError).status).toBeUndefined();
  });

  it('pembatalan lewat AbortSignal diteruskan apa adanya', async () => {
    fetchMock.mockRejectedValue(new DOMException('aborted', 'AbortError'));

    const error = await apiRequest('/auth/me', { signal: AbortSignal.abort() }).catch(
      (e: unknown) => e,
    );

    expect(error).toBeInstanceOf(DOMException);
    expect((error as DOMException).name).toBe('AbortError');
  });

  it('body sukses yang bukan JSON menjadi ApiUnavailableError', async () => {
    fetchMock.mockResolvedValue(new Response('not json', { status: 200 }));

    await expect(apiRequest('/x')).rejects.toBeInstanceOf(ApiUnavailableError);
  });
});

describe('authApi', () => {
  it('login mengirim kredensial dan mengembalikan user dari envelope data', async () => {
    const user = {
      id: '0190a000-0000-7000-8000-000000000001',
      email: 'a@example.com',
      displayName: 'A',
      isEmailVerified: true,
      timezone: 'Asia/Jakarta',
      createdAt: '2026-12-25T00:00:00.000Z',
    };
    fetchMock.mockResolvedValue(json({ data: user }));

    await expect(authApi.login({ email: 'a@example.com', password: 'secret' })).resolves.toEqual(
      user,
    );
    const { url, init } = lastRequest();
    expect(url).toBe('/api/v1/auth/login');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ email: 'a@example.com', password: 'secret' });
  });

  it('revokeSession memakai DELETE dengan id yang di-encode', async () => {
    document.cookie = 'finora_csrf=tok; path=/';
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await authApi.revokeSession('a/b');

    const { url, init, headers } = lastRequest();
    expect(url).toBe('/api/v1/auth/sessions/a%2Fb');
    expect(init.method).toBe('DELETE');
    expect(headers.get('X-CSRF-Token')).toBe('tok');
  });

  it('listSessions mengembalikan array dari envelope data', async () => {
    fetchMock.mockResolvedValue(json({ data: [] }));

    await expect(authApi.listSessions()).resolves.toEqual([]);
    expect(lastRequest().url).toBe('/api/v1/auth/sessions');
  });
});
