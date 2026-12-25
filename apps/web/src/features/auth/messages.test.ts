import { describe, expect, it } from 'vitest';
import { ApiError, ApiUnavailableError } from '@/lib/api';
import { MESSAGES, formErrorsFromApi, rateLimitedMessage } from './messages';

function apiError(code: 'VALIDATION_ERROR' | 'CSRF_INVALID', errors?: Record<string, string[]>) {
  return new ApiError({ type: 'about:blank', title: 'x', status: 400, code, errors });
}

describe('rateLimitedMessage', () => {
  it.each([
    [1, 1],
    [60, 1],
    [61, 2],
    [900, 15],
    [3600, 60],
  ])('%i detik ditampilkan sebagai %i menit (dibulatkan ke atas)', (seconds, minutes) => {
    expect(rateLimitedMessage(seconds)).toBe(
      `Terlalu banyak percobaan. Coba lagi dalam ${minutes} menit.`,
    );
  });

  it('tanpa Retry-After memakai pesan umum', () => {
    expect(rateLimitedMessage(undefined)).toBe(MESSAGES.rateLimitedLater);
  });
});

describe('formErrorsFromApi', () => {
  it('field yang tidak dikenal form menjadi pesan umum, bukan dibuang diam-diam', () => {
    expect(formErrorsFromApi(apiError('VALIDATION_ERROR', { userId: ['x'] }), ['email'])).toEqual({
      form: MESSAGES.unexpected,
      fields: {},
    });
  });

  it('field yang dikenal memakai pesan Indonesia, bukan pesan API', () => {
    const result = formErrorsFromApi(
      apiError('VALIDATION_ERROR', { email: ['email must be an email'] }),
      ['email'],
    );
    expect(result.form).toBeUndefined();
    expect(result.fields.email).toMatch(/^Masukkan alamat email yang valid/);
  });

  it('CSRF_INVALID dan error lain menjadi pesan umum', () => {
    expect(formErrorsFromApi(apiError('CSRF_INVALID'), []).form).toBe(MESSAGES.unexpected);
    expect(formErrorsFromApi(new Error('x'), []).form).toBe(MESSAGES.unexpected);
  });

  it('kegagalan jaringan memakai pesan gangguan', () => {
    expect(formErrorsFromApi(new ApiUnavailableError('down'), []).form).toBe(MESSAGES.unavailable);
  });
});
