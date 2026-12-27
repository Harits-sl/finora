'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FormAlert } from '@/features/auth/components';
import { formatDateTime } from '@/features/account-security/session-display';
import { LoadError } from '@/features/finance/components';
import { ApiError } from '@/lib/api';
import type { ReversalSummary } from '@finora/contracts';
import Link from 'next/link';
import { useState } from 'react';
import { clearDraft, loadDraft } from './correction';
import { DetailRow, ReverseDialog, ReversedBadge } from './shared';

export function EntryError({
  error,
  back,
  missing,
  onRetry,
}: {
  error: unknown;
  back: React.ReactNode;
  missing: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      {back}
      {error instanceof ApiError && error.code === 'NOT_FOUND' ? (
        <FormAlert variant="error">{missing}</FormAlert>
      ) : (
        <LoadError error={error} onRetry={onRetry} />
      )}
    </div>
  );
}

export function BackLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="text-sm text-link underline-offset-4 hover:underline">
      ← {children}
    </Link>
  );
}

/** Bagian detail yang sama untuk transaksi dan transfer: tidak ada aksi hapus, hanya pembatalan. */
export function EntryDetail({
  id,
  noun,
  title,
  amount,
  reversal,
  timeZone,
  rows,
  extraActions,
  back,
  reverse,
  onReversed,
  onCorrect,
}: {
  id: string;
  noun: 'transaksi' | 'transfer';
  title: string;
  amount: string;
  reversal: ReversalSummary | null;
  timeZone: string;
  rows: React.ReactNode;
  extraActions?: React.ReactNode;
  back: React.ReactNode;
  reverse: (reason: string) => Promise<unknown>;
  onReversed: () => void;
  onCorrect: () => void;
}) {
  const [reversing, setReversing] = useState(false);
  const [, setDiscarded] = useState(false);
  const unfinished = loadDraft(id) !== undefined;

  return (
    <div className="flex flex-col gap-6">
      {back}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold break-words">{title}</h1>
        {reversal && <ReversedBadge />}
      </div>
      {unfinished && (
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-warning-subtle p-4">
          <p className="text-sm">
            Koreksi {noun} ini belum selesai: pengganti belum dipastikan tersimpan.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={onCorrect}>Lanjutkan koreksi</Button>
            <Button
              variant="outline"
              onClick={() => {
                clearDraft(id);
                setDiscarded(true);
              }}
            >
              Buang isian
            </Button>
          </div>
        </div>
      )}
      <Card>
        <CardContent className="flex flex-col">
          <p
            className={
              reversal
                ? 'text-2xl font-semibold text-muted-foreground tabular-nums line-through'
                : 'text-2xl font-semibold tabular-nums'
            }
          >
            {amount}
          </p>
          <dl className="divide-y divide-border">
            {rows}
            {reversal && (
              <>
                <DetailRow label="Dibatalkan pada">
                  {formatDateTime(reversal.createdAt, timeZone)}
                </DetailRow>
                <DetailRow label="Alasan pembatalan">{reversal.reason}</DetailRow>
              </>
            )}
          </dl>
        </CardContent>
      </Card>
      {!reversal && (
        <div className="flex flex-wrap gap-2">
          {extraActions}
          <Button variant="outline" onClick={onCorrect}>
            Koreksi
          </Button>
          <Button variant="destructive" onClick={() => setReversing(true)}>
            Batalkan {noun}
          </Button>
        </div>
      )}
      {reversing && (
        <ReverseDialog
          title={`Batalkan ${noun} ini?`}
          reverse={reverse}
          onClose={() => setReversing(false)}
          onDone={() => {
            setReversing(false);
            onReversed();
          }}
        />
      )}
    </div>
  );
}
