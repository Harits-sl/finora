import { describe, expect, it } from 'vitest';
import { ApiException } from '../errors/api.exception.js';
import { parseIdempotencyKey } from './idempotency-key.decorator.js';

function rejectionOf(value: string | string[] | undefined): ApiException {
  try {
    parseIdempotencyKey(value);
  } catch (error) {
    if (error instanceof ApiException) {
      return error;
    }
    throw error;
  }
  throw new Error('Expected parseIdempotencyKey to reject');
}

describe('parseIdempotencyKey (IB-17)', () => {
  it('menerima 1–255 karakter ASCII terlihat', () => {
    expect(parseIdempotencyKey('a')).toBe('a');
    expect(parseIdempotencyKey('!~')).toBe('!~');
    expect(parseIdempotencyKey('k'.repeat(255))).toBe('k'.repeat(255));
  });

  it.each([
    ['tidak ada', undefined],
    ['kosong', ''],
    ['terlalu panjang', 'k'.repeat(256)],
    ['spasi', 'a b'],
    ['tab', 'a\tb'],
    ['non-ASCII', 'kunci-ü'],
    ['header ganda', ['a', 'b']],
  ])('menolak %s dengan 400 VALIDATION_ERROR', (_label, value) => {
    const error = rejectionOf(value);
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.status).toBe(400);
    expect(Object.keys(error.errors ?? {})).toEqual(['Idempotency-Key']);
  });
});
