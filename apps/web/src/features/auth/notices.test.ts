import { describe, expect, it } from 'vitest';
import { RESET_NOTICE, VERIFIED_NOTICE, loginNotice } from './notices';

describe('loginNotice', () => {
  it('memetakan notice yang dikenal ke teks', () => {
    expect(loginNotice(VERIFIED_NOTICE)).toBe('Email berhasil diverifikasi. Silakan masuk.');
    expect(loginNotice(RESET_NOTICE)).toMatch(/^Password berhasil diganti/);
  });

  it.each([undefined, '', 'lainnya', 'toString', '__proto__', ['verified']])(
    'nilai %j tidak menghasilkan pemberitahuan',
    (value) => {
      expect(loginNotice(value)).toBeUndefined();
    },
  );
});
