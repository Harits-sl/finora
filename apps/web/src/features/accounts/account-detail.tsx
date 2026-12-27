'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FormAlert } from '@/features/auth/components';
import { formatDateTime } from '@/features/account-security/session-display';
import { LoadError, LoadingText, Pager } from '@/features/finance/components';
import { useLoad } from '@/features/finance/use-api';
import { ApiError } from '@/lib/api';
import { accountsApi } from '@/lib/finance-api';
import { formatMoney } from '@/lib/money';
import Link from 'next/link';
import { useState } from 'react';
import { ACCOUNT_TYPE_LABELS, LEDGER_ENTRY_LABELS } from './labels';

export function AccountDetail({ id, timeZone }: { id: string; timeZone: string }) {
  const [page, setPage] = useState(1);
  const [account, reloadAccount] = useLoad(() => accountsApi.get(id), id);
  const [entries, reloadEntries] = useLoad(
    () => accountsApi.ledgerEntries(id, page),
    `${id}:${page}`,
  );

  const back = (
    <Link href="/accounts" className="text-sm text-link underline-offset-4 hover:underline">
      ← Semua rekening
    </Link>
  );

  if (account.kind === 'loading') return <LoadingText>Memuat rekening…</LoadingText>;
  if (account.kind === 'error') {
    const missing = account.error instanceof ApiError && account.error.code === 'NOT_FOUND';
    return (
      <div className="flex flex-col gap-4">
        {back}
        {missing ? (
          <FormAlert variant="error">Rekening tidak ditemukan atau sudah dihapus.</FormAlert>
        ) : (
          <LoadError error={account.error} onRetry={reloadAccount} />
        )}
      </div>
    );
  }

  const { name, type, balance, currencyCode } = account.data;
  return (
    <div className="flex flex-col gap-6">
      {back}
      <div>
        <h1 className="text-2xl font-semibold break-words">{name}</h1>
        <p className="text-sm text-muted-foreground">{ACCOUNT_TYPE_LABELS[type]}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" asChild>
          <Link href={`/transactions?new=1&accountId=${id}`}>Catat transaksi</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href={`/transactions/transfers?new=1&from=${id}`}>Transfer</Link>
        </Button>
      </div>
      <Card>
        <CardContent className="flex flex-col gap-1">
          <p className="text-sm text-muted-foreground">Saldo</p>
          <p className="text-2xl font-semibold tabular-nums">
            {formatMoney(balance, currencyCode)}
          </p>
        </CardContent>
      </Card>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Riwayat saldo</h2>
        {entries.kind === 'loading' && <LoadingText>Memuat riwayat…</LoadingText>}
        {entries.kind === 'error' && <LoadError error={entries.error} onRetry={reloadEntries} />}
        {entries.kind === 'ready' && entries.data.data.length === 0 && (
          <p className="text-sm text-muted-foreground">Belum ada pergerakan saldo.</p>
        )}
        {entries.kind === 'ready' && entries.data.data.length > 0 && (
          <>
            <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
              {entries.data.data.map((entry) => (
                <li key={entry.id} className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{LEDGER_ENTRY_LABELS[entry.entryType]}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDateTime(entry.effectiveAt, timeZone)}
                    </p>
                  </div>
                  {/* Arah ditandai tanda plus/minus, bukan hanya warna. */}
                  <span className="shrink-0 font-semibold tabular-nums">
                    {entry.direction === 'CREDIT' ? '+' : '−'}
                    {formatMoney(entry.amount, entry.currencyCode)}
                  </span>
                </li>
              ))}
            </ul>
            <Pager page={page} totalPages={entries.data.meta.totalPages} onChange={setPage} />
          </>
        )}
      </section>
    </div>
  );
}
