// API client browser untuk apps/api (DEC-052 tahap 2.9).
// Same-origin (DEC-047 IB-01): path relatif `/api/v1`, cookie session dikirim browser otomatis.
import {
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
  ERROR_DEFINITIONS,
  type ErrorCode,
  type ProblemDetails,
} from '@finora/contracts';

export const API_BASE_PATH = '/api/v1';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** Error dari API dalam format Problem Details (DEC-018). Tentukan perilaku dari `code`. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly title: string;
  readonly detail: string | undefined;
  /** Error per field untuk `VALIDATION_ERROR`; kunci = nama field request. */
  readonly fieldErrors: Readonly<Record<string, string[]>>;
  /** Dari header `Retry-After` pada `RATE_LIMITED`, dalam detik. */
  readonly retryAfterSeconds: number | undefined;

  constructor(problem: ProblemDetails, retryAfterSeconds?: number) {
    super(problem.detail ?? problem.title);
    this.name = 'ApiError';
    this.status = problem.status;
    this.code = problem.code;
    this.title = problem.title;
    this.detail = problem.detail;
    this.fieldErrors = problem.errors ?? {};
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/**
 * API tidak dapat dihubungi atau membalas di luar kontrak (misalnya `502` dari proxy
 * berupa HTML). UI menampilkan pesan gangguan umum.
 */
export class ApiUnavailableError extends Error {
  /** Status HTTP bila ada response; `undefined` bila request gagal di jaringan. */
  readonly status: number | undefined;

  constructor(message: string, status?: number, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'ApiUnavailableError';
    this.status = status;
  }
}

export interface ApiRequestOptions {
  method?: HttpMethod;
  /** Diserialisasi sebagai JSON. */
  body?: unknown;
  signal?: AbortSignal;
  /** Header `Idempotency-Key` untuk operasi pembuatan finansial (DEC-033). */
  idempotencyKey?: string;
}

/**
 * Mengirim request ke API dan mengembalikan body JSON (atau `undefined` untuk `204`).
 * Melempar `ApiError` untuk Problem Details dan `ApiUnavailableError` untuk kegagalan lain.
 */
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const headers = new Headers({ Accept: 'application/json' });
  if (options.idempotencyKey !== undefined) {
    headers.set('Idempotency-Key', options.idempotencyKey);
  }
  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  if (STATE_CHANGING_METHODS.has(method)) {
    // Signed double-submit (IB-07): cookie ada sejak login; sebelum login server hanya memeriksa Origin.
    const csrfToken = readCookie(CSRF_COOKIE_NAME);
    if (csrfToken) {
      headers.set(CSRF_HEADER_NAME, csrfToken);
    }
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_PATH}${path}`, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: 'same-origin',
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error;
    }
    throw new ApiUnavailableError('Tidak dapat menghubungi server', undefined, { cause: error });
  }

  return readResponse<T>(response);
}

/** Mengubah `Response` API menjadi data atau error bertipe. */
export async function readResponse<T>(response: Response): Promise<T> {
  if (response.ok) {
    if (response.status === 204) {
      return undefined as T;
    }
    try {
      return (await response.json()) as T;
    } catch (error) {
      throw new ApiUnavailableError('Response server tidak valid', response.status, {
        cause: error,
      });
    }
  }

  const problem = await readProblem(response);
  if (problem === undefined) {
    throw new ApiUnavailableError(`Server membalas status ${response.status}`, response.status);
  }
  throw new ApiError(problem, parseRetryAfter(response.headers.get('Retry-After')));
}

async function readProblem(response: Response): Promise<ProblemDetails | undefined> {
  const contentType = response.headers.get('Content-Type') ?? '';
  if (!contentType.includes('application/problem+json')) {
    return undefined;
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return undefined;
  }
  return isProblemDetails(body) ? body : undefined;
}

function isProblemDetails(value: unknown): value is ProblemDetails {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.code === 'string' &&
    Object.hasOwn(ERROR_DEFINITIONS, candidate.code) &&
    typeof candidate.status === 'number' &&
    typeof candidate.title === 'string'
  );
}

/** API mengirim `Retry-After` dalam detik (RFC 9110 delay-seconds). */
function parseRetryAfter(value: string | null): number | undefined {
  if (value === null || !/^\d+$/.test(value.trim())) {
    return undefined;
  }
  return Number(value.trim());
}

function readCookie(name: string): string | undefined {
  if (typeof document === 'undefined') {
    return undefined;
  }
  for (const part of document.cookie.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1 || part.slice(0, separator).trim() !== name) {
      continue;
    }
    const raw = part.slice(separator + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return undefined;
}
