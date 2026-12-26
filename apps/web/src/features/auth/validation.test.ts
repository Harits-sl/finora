import { describe, expect, it } from 'vitest';
import { validateDisplayName } from './validation';

describe('validateDisplayName', () => {
  it.each(['Budi\tSantoso', 'Budi\nSantoso', 'Budi\u2028Santoso', 'a\u0000b'])(
    'menolak %j dengan pesan yang menyebut penyebabnya',
    (name) => {
      expect(validateDisplayName(name)).toContain('karakter kontrol');
    },
  );

  it('menerima nama biasa, termasuk emoji', () => {
    expect(validateDisplayName('  Budi Santoso 😀 ')).toBeUndefined();
  });
});
