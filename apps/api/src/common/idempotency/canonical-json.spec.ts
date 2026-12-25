import { describe, expect, it } from 'vitest';
import { canonicalJson, requestHash } from './canonical-json.js';

describe('canonicalJson (IB-18)', () => {
  it('mengurutkan key objek secara rekursif', () => {
    expect(canonicalJson({ b: 1, a: { d: [3, { y: 1, x: 2 }], c: null } })).toBe(
      '{"a":{"c":null,"d":[3,{"x":2,"y":1}]},"b":1}',
    );
  });

  it('mempertahankan urutan array', () => {
    expect(canonicalJson([2, 1])).not.toBe(canonicalJson([1, 2]));
  });

  it('membuang undefined seperti JSON.stringify dan memakai toJSON', () => {
    expect(canonicalJson({ a: undefined, at: new Date('2026-12-25T00:00:00.000Z') })).toBe(
      '{"at":"2026-12-25T00:00:00.000Z"}',
    );
  });

  it('menganggap instance class sama dengan objek biasa berisi field yang sama', () => {
    class Dto {
      constructor(
        readonly amount: string,
        readonly note: string,
      ) {}
    }
    expect(canonicalJson(new Dto('1000.0000', 'kopi'))).toBe(
      canonicalJson({ note: 'kopi', amount: '1000.0000' }),
    );
  });
});

describe('requestHash', () => {
  it('menghasilkan SHA-256 hex yang sama untuk payload setara', () => {
    const hash = requestHash({ b: 2, a: 1 });
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(requestHash({ a: 1, b: 2 })).toBe(hash);
    expect(requestHash({ a: 1, b: 3 })).not.toBe(hash);
  });
});
