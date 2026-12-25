import { describe, expect, it } from 'vitest';
import {
  hashPassword,
  passwordPolicyViolation,
  verifyAgainstDummy,
  verifyPassword,
} from './password.js';

describe('verifyAgainstDummy (DEC-050)', () => {
  it('always fails, so an unknown email can never log in', async () => {
    await expect(verifyAgainstDummy('kata sandi apa pun')).resolves.toBe(false);
    await expect(verifyAgainstDummy('')).resolves.toBe(false);
  });
});

describe('hashPassword (IB-11)', () => {
  it('produces an Argon2id hash with the OWASP minimum parameters', async () => {
    const hash = await hashPassword('correct horse battery staple');
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  });

  it('salts every hash, so the same password gives different hashes', async () => {
    const password = 'correct horse battery staple';
    expect(await hashPassword(password)).not.toBe(await hashPassword(password));
  });

  it('verifies only the original password', async () => {
    const hash = await hashPassword('correct horse battery staple');
    await expect(verifyPassword(hash, 'correct horse battery staple')).resolves.toBe(true);
    await expect(verifyPassword(hash, 'Correct horse battery staple')).resolves.toBe(false);
  });

  it('still verifies a hash created with different (older) parameters', async () => {
    // Hash dengan memori 4096 KiB, iterasi 3: harus tetap dapat diverifikasi setelah parameter berubah.
    const { hash, argon2id } = await import('argon2');
    const legacy = await hash('old password value', {
      type: argon2id,
      memoryCost: 4096,
      timeCost: 3,
      parallelism: 1,
    });
    await expect(verifyPassword(legacy, 'old password value')).resolves.toBe(true);
  });
});

describe('passwordPolicyViolation (IB-10)', () => {
  it('rejects a password equal to the email, ignoring case and surrounding spaces', () => {
    expect(passwordPolicyViolation('budi.santoso@example.com', 'budi.santoso@example.com')).toBe(
      'Password must not be the same as the email',
    );
    expect(
      passwordPolicyViolation(' Budi.Santoso@Example.com ', 'budi.santoso@example.com'),
    ).not.toBeNull();
  });

  it('accepts any other password without composition rules', () => {
    expect(passwordPolicyViolation('semua huruf kecil saja', 'budi@example.com')).toBeNull();
    expect(passwordPolicyViolation('budi@example.com!', 'budi@example.com')).toBeNull();
  });
});
