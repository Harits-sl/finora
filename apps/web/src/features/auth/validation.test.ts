import { describe, expect, it } from 'vitest';
import { validateDisplayName } from './validation';

describe('validateDisplayName', () => {
  it.each([
    'Budi\tSantoso',
    'Budi\nSantoso',
    'Budi\u2028Santoso',
    'a\u0000b',
    'Budi 😀',
    'Budi ❤️',
    'Budi 🇮🇩',
    'Budi 1️⃣',
    'Budi\u200B',
  ])('menolak %j dengan pesan yang menyebut penyebabnya', (name) => {
    expect(validateDisplayName(name)).toContain('emoji');
  });

  it.each(['  Budi Santoso  ', "Nur'aini 2 (PT. A&B) #1 *", 'José 王', 'Acme© Bank® Pay™'])(
    'menerima %j',
    (name) => {
      expect(validateDisplayName(name)).toBeUndefined();
    },
  );
});
