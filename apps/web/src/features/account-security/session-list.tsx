'use client';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/features/auth/components';
import { formErrorsFromApi, isUnauthenticated, MESSAGES } from '@/features/auth/messages';
import { ApiError } from '@/lib/api';
import { authApi } from '@/lib/auth-api';
import type { SessionResponse } from '@finora/contracts';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { deviceLabel, formatDateTime } from './session-display';

type LoadState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; sessions: SessionResponse[] };

/**
 * Daftar session aktif (DEC-047): setiap perangkat punya session sendiri dan dapat dicabut.
 * Session perangkat ini tidak dicabut dari sini; gunakan tombol Keluar.
 * `reloadKey` berubah setelah ganti password, karena session lain ikut dicabut.
 */
export function SessionList({ timeZone, reloadKey }: { timeZone: string; reloadKey: number }) {
  const router = useRouter();
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [revoking, setRevoking] = useState<string>();
  const [revokeError, setRevokeError] = useState<string>();

  const handleUnauthenticated = useCallback(
    (error: unknown) => {
      if (!isUnauthenticated(error)) return false;
      router.replace('/login');
      return true;
    },
    [router],
  );

  /** Bertambah saat pengguna menekan "Muat ulang". */
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Hasil request lama diabaikan bila effect dijalankan ulang sebelum selesai.
    let ignore = false;
    authApi.listSessions().then(
      (sessions) => {
        if (!ignore) setState({ kind: 'ready', sessions });
      },
      (error: unknown) => {
        if (ignore || handleUnauthenticated(error)) return;
        setState({
          kind: 'error',
          message: formErrorsFromApi(error, []).form ?? MESSAGES.unexpected,
        });
      },
    );
    return () => {
      ignore = true;
    };
  }, [handleUnauthenticated, reloadKey, attempt]);

  async function revoke(id: string) {
    setRevoking(id);
    setRevokeError(undefined);
    try {
      await authApi.revokeSession(id);
      removeSession(id);
    } catch (error) {
      if (handleUnauthenticated(error)) return;
      if (error instanceof ApiError && error.code === 'NOT_FOUND') {
        // Session sudah tidak aktif (kedaluwarsa atau dicabut di tempat lain).
        removeSession(id);
      } else {
        setRevokeError(formErrorsFromApi(error, []).form ?? MESSAGES.unexpected);
      }
    } finally {
      setRevoking(undefined);
    }
  }

  function removeSession(id: string) {
    setState((current) =>
      current.kind === 'ready'
        ? { kind: 'ready', sessions: current.sessions.filter((session) => session.id !== id) }
        : current,
    );
  }

  if (state.kind === 'loading') {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Memuat daftar perangkat…
      </p>
    );
  }
  if (state.kind === 'error') {
    return (
      <div className="flex flex-col gap-3">
        <FormAlert variant="error">{state.message}</FormAlert>
        <Button
          variant="outline"
          className="self-start"
          onClick={() => {
            setState({ kind: 'loading' });
            setAttempt((value) => value + 1);
          }}
        >
          Muat ulang
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {revokeError && <FormAlert variant="error">{revokeError}</FormAlert>}
      <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
        {state.sessions.map((session) => (
          <li
            key={session.id}
            className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 flex-col gap-1">
              <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                <span title={session.userAgent ?? undefined}>{deviceLabel(session.userAgent)}</span>
                {session.isCurrent && (
                  <span className="rounded-md bg-success-subtle px-2 py-0.5 text-xs font-medium text-success">
                    Perangkat ini
                  </span>
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                Masuk {formatDateTime(session.createdAt, timeZone)} · Aktif terakhir{' '}
                {formatDateTime(session.lastActivityAt, timeZone)}
              </p>
            </div>
            {!session.isCurrent && (
              <Button
                variant="outline"
                className="self-start sm:self-auto"
                disabled={revoking === session.id}
                aria-label={`Keluarkan ${deviceLabel(session.userAgent)}`}
                onClick={() => void revoke(session.id)}
              >
                Keluarkan
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
