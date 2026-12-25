import { createHash } from 'node:crypto';

/**
 * Serialisasi JSON dengan key objek terurut secara rekursif (IB-18), sehingga payload yang sama
 * dengan urutan field berbeda menghasilkan string yang sama. Urutan array dipertahankan.
 * Nilai yang tidak dikirim JSON (`undefined`, function) dibuang seperti `JSON.stringify`.
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(normalize(value));
}

export function requestHash(body: unknown): string {
  return createHash('sha256').update(canonicalJson(body)).digest('hex');
}

function normalize(value: unknown): unknown {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  const withToJson = value as { toJSON?: () => unknown };
  if (typeof withToJson.toJSON === 'function') {
    return normalize(withToJson.toJSON());
  }
  if (Array.isArray(value)) {
    return value.map((item) => normalize(item));
  }
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(value).sort()) {
    sorted[key] = normalize((value as Record<string, unknown>)[key]);
  }
  return sorted;
}
