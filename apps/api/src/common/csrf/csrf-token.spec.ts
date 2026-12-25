import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { csrfTokenFor, isValidCsrfToken } from './csrf-token.js';

const SECRET = 's'.repeat(32);
const SESSION = '0190f4c8-0000-7000-8000-000000000001';

describe('csrfTokenFor (IB-07)', () => {
  it('is the base64url HMAC-SHA256 of the session id keyed with CSRF_SECRET', () => {
    const expected = createHmac('sha256', SECRET).update(SESSION).digest('base64url');
    expect(csrfTokenFor(SESSION, SECRET)).toBe(expected);
  });

  it('differs per session and per secret, so a token cannot be reused elsewhere', () => {
    const token = csrfTokenFor(SESSION, SECRET);
    expect(csrfTokenFor('0190f4c8-0000-7000-8000-000000000002', SECRET)).not.toBe(token);
    expect(csrfTokenFor(SESSION, 't'.repeat(32))).not.toBe(token);
  });
});

describe('isValidCsrfToken', () => {
  const valid = csrfTokenFor(SESSION, SECRET);

  it('accepts the token of the active session', () => {
    expect(isValidCsrfToken(valid, SESSION, SECRET)).toBe(true);
  });

  it.each([
    ['a missing token', undefined],
    ['an empty token', ''],
    ['a tampered token', `${valid.slice(0, -1)}${valid.endsWith('A') ? 'B' : 'A'}`],
    ['a truncated token', valid.slice(0, -2)],
    ['a token with extra characters', `${valid}x`],
  ])('rejects %s', (_label, provided) => {
    expect(isValidCsrfToken(provided, SESSION, SECRET)).toBe(false);
  });
});
