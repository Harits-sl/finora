import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { generateToken, hashToken, hoursFrom } from './auth-token.js';

describe('generateToken (IB-12)', () => {
  it('encodes 32 random bytes as URL-safe base64 without padding', () => {
    const { token } = generateToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
  });

  it('returns the SHA-256 of the token as the value to store', () => {
    const { token, tokenHash } = generateToken();
    expect(tokenHash).toBe(createHash('sha256').update(token).digest('hex'));
    expect(hashToken(token)).toBe(tokenHash);
    expect(tokenHash).not.toContain(token);
  });

  it('does not repeat tokens', () => {
    const tokens = new Set(Array.from({ length: 1000 }, () => generateToken().token));
    expect(tokens.size).toBe(1000);
  });
});

describe('hoursFrom', () => {
  it('adds whole hours', () => {
    const now = new Date('2026-12-25T10:00:00.000Z');
    expect(hoursFrom(now, 24).toISOString()).toBe('2026-12-26T10:00:00.000Z');
  });
});
