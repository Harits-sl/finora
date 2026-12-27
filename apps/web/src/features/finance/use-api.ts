'use client';

import { formErrorsFromApi, isUnauthenticated, MESSAGES } from '@/features/auth/messages';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

/** Session berakhir saat aksi di klien: arahkan ke login (DEC-052). */
export function useUnauthenticatedRedirect(): (error: unknown) => boolean {
  const router = useRouter();
  return useCallback(
    (error: unknown) => {
      if (!isUnauthenticated(error)) return false;
      router.replace('/login');
      return true;
    },
    [router],
  );
}

export function generalMessage(error: unknown): string {
  return formErrorsFromApi(error, []).form ?? MESSAGES.unexpected;
}

export type Loaded<T> =
  { kind: 'loading' } | { kind: 'error'; error: unknown } | { kind: 'ready'; data: T };

/**
 * Memuat data saat mount dan saat `key` berubah. `reload` memuat ulang tanpa mengosongkan data
 * yang sedang tampil. Hasil request lama diabaikan.
 */
export function useLoad<T>(load: () => Promise<T>, key: string): [Loaded<T>, () => void] {
  const redirected = useUnauthenticatedRedirect();
  const [state, setState] = useState<{ key: string; value: Loaded<T> }>({
    key,
    value: { kind: 'loading' },
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let ignore = false;
    load().then(
      (data) => {
        if (!ignore) setState({ key, value: { kind: 'ready', data } });
      },
      (error: unknown) => {
        if (ignore || redirected(error)) return;
        setState({ key, value: { kind: 'error', error } });
      },
    );
    return () => {
      ignore = true;
    };
    // `load` dibuat ulang setiap render; `key` yang menentukan kapan memuat ulang.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt, redirected]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  return [state.key === key ? state.value : { kind: 'loading' }, reload];
}
