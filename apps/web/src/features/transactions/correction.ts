// Koreksi = reversal lalu entri pengganti lewat dua request (DEC-054 tahap 3.9).
import { ApiError } from '@/lib/api';
import type { ReversalSummary } from '@finora/contracts';

/**
 * Isian koreksi disimpan di `sessionStorage` sejak sebelum reversal dikirim sampai pengganti
 * tersimpan, sehingga dapat dilanjutkan setelah dialog ditutup atau halaman dimuat ulang.
 */
export interface CorrectionDraft<V> {
  values: V;
  reason: string;
  /** Idempotency key dan body pengganti terakhir; retry dengan isi sama tidak menggandakan. */
  attempt?: { key: string; body: string };
}

const storageKey = (id: string) => `finora:correction:${id}`;

export function loadDraft<V>(id: string): CorrectionDraft<V> | undefined {
  try {
    const raw = sessionStorage.getItem(storageKey(id));
    return raw ? (JSON.parse(raw) as CorrectionDraft<V>) : undefined;
  } catch {
    return undefined;
  }
}

export function saveDraft<V>(id: string, draft: CorrectionDraft<V>): void {
  sessionStorage.setItem(storageKey(id), JSON.stringify(draft));
}

export function clearDraft(id: string): void {
  sessionStorage.removeItem(storageKey(id));
}

/**
 * Membatalkan entri asli. `ALREADY_REVERSED` dengan alasan yang sama berarti request sebelumnya
 * berhasil tetapi responsnya hilang; alasan berbeda berarti dibatalkan di tempat lain.
 */
export async function ensureReversed(
  reason: string,
  reverse: (reason: string) => Promise<unknown>,
  current: () => Promise<{ reversal: ReversalSummary | null }>,
): Promise<void> {
  try {
    await reverse(reason);
  } catch (error) {
    if (error instanceof ApiError && error.code === 'ALREADY_REVERSED') {
      if ((await current()).reversal?.reason === reason) return;
    }
    throw error;
  }
}

/** Key yang sama untuk body yang sama (IB-17). */
export function nextAttempt(
  previous: { key: string; body: string } | undefined,
  body: object,
): { key: string; body: string } {
  const serialized = JSON.stringify(body);
  return previous?.body === serialized ? previous : { key: crypto.randomUUID(), body: serialized };
}
