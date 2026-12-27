'use client';

import { useUnauthenticatedRedirect } from '@/features/finance/use-api';
import { ApiError } from '@/lib/api';
import { useRef, useState } from 'react';
import {
  clearDraft,
  ensureReversed,
  loadDraft,
  nextAttempt,
  saveDraft,
  type CorrectionDraft,
} from './correction';
import { financeMessage } from './messages';

export interface CorrectionTarget {
  id: string;
  reversed: boolean;
  reverse: (reason: string) => Promise<unknown>;
  current: () => Promise<{ reversal: { id: string; reason: string; createdAt: string } | null }>;
}

/**
 * Submit form transaksi dan transfer. Tanpa `correction` hanya membuat entri; dengan
 * `correction` membatalkan entri asli lebih dulu.
 */
export function useEntrySubmit<V>(correction: CorrectionTarget | undefined) {
  const redirected = useUnauthenticatedRedirect();
  const [draft] = useState(() => (correction ? loadDraft<V>(correction.id) : undefined));
  const attempt = useRef(draft?.attempt);
  const [reversed, setReversed] = useState(correction?.reversed ?? false);
  const [formError, setFormError] = useState<string>();

  async function submit<R>(
    values: V,
    reason: string,
    body: object,
    create: (key: string) => Promise<R>,
    onFieldError: (error: ApiError) => boolean,
  ): Promise<R | undefined> {
    setFormError(undefined);
    let done = reversed;
    const next = nextAttempt(attempt.current, body);
    attempt.current = next;
    const stored: CorrectionDraft<V> = { values, reason, attempt: next };
    try {
      if (correction) {
        saveDraft(correction.id, stored);
        if (!done) {
          await ensureReversed(reason, correction.reverse, correction.current);
          done = true;
          setReversed(true);
        }
      }
      const created = await create(next.key);
      if (correction) clearDraft(correction.id);
      return created;
    } catch (error) {
      if (redirected(error)) return undefined;
      // Reversal ditolak server: tidak ada yang berubah, jadi isian tidak perlu disimpan.
      if (correction && !done && error instanceof ApiError) clearDraft(correction.id);
      if (error instanceof ApiError && onFieldError(error) && !(correction && done)) {
        return undefined;
      }
      const message = financeMessage(error);
      setFormError(
        correction && done
          ? `Entri lama sudah dibatalkan, tetapi penggantinya belum tersimpan. ${message} Isian ini disimpan; perbaiki lalu simpan lagi.`
          : message,
      );
      return undefined;
    }
  }

  return { draft, reversed, formError, submit };
}
