'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatDateTime } from '@/features/account-security/session-display';
import { LoadError, LoadingText, Pager } from '@/features/finance/components';
import { useLoad } from '@/features/finance/use-api';
import { accountsApi, transfersApi } from '@/lib/finance-api';
import { formatMoney } from '@/lib/money';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { referenceName, ReversedBadge, TransactionTabs } from './shared';
import { TransferFormDialog } from './transfer-form';

export function TransfersView({
  timeZone,
  openForm = false,
  initialFromId,
}: {
  timeZone: string;
  openForm?: boolean;
  initialFromId?: string;
}) {
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(openForm);
  const [accounts, reloadAccounts] = useLoad(() => accountsApi.listAll(), 'accounts');
  const [state, reload] = useLoad(() => transfersApi.list(page), String(page));
  const list = accounts.kind === 'ready' ? accounts.data : [];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Transfer</h1>
        <Button size="lg" disabled={list.length < 2} onClick={() => setCreating(true)}>
          <Plus aria-hidden="true" />
          Transfer baru
        </Button>
      </div>
      <TransactionTabs />
      {accounts.kind === 'error' && <LoadError error={accounts.error} onRetry={reloadAccounts} />}
      {accounts.kind === 'ready' && list.length < 2 && (
        <p className="text-sm text-muted-foreground">
          Transfer membutuhkan minimal dua rekening.{' '}
          <Link href="/accounts" className="text-link underline-offset-4 hover:underline">
            Kelola rekening
          </Link>
        </p>
      )}
      {state.kind === 'loading' && <LoadingText>Memuat transfer…</LoadingText>}
      {state.kind === 'error' && <LoadError error={state.error} onRetry={reload} />}
      {state.kind === 'ready' && state.data.data.length === 0 && (
        <Card>
          <CardContent className="text-sm text-muted-foreground">Belum ada transfer.</CardContent>
        </Card>
      )}
      {state.kind === 'ready' && state.data.data.length > 0 && (
        <>
          <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
            {state.data.data.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/transactions/transfers/${item.id}`}
                  className="flex items-center justify-between gap-3 p-4 hover:bg-accent"
                >
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      {referenceName(item.fromAccount)} → {referenceName(item.toAccount)}
                      {item.reversal && <ReversedBadge />}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {formatDateTime(item.occurredAt, timeZone)}
                      {item.note && ` · ${item.note}`}
                    </span>
                  </span>
                  <span
                    className={
                      item.reversal
                        ? 'shrink-0 font-semibold text-muted-foreground tabular-nums line-through'
                        : 'shrink-0 font-semibold tabular-nums'
                    }
                  >
                    {formatMoney(item.amount, item.currencyCode)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Pager page={page} totalPages={state.data.meta.totalPages} onChange={setPage} />
        </>
      )}
      {creating && list.length >= 2 && (
        <TransferFormDialog
          accounts={list}
          timeZone={timeZone}
          initialFromId={initialFromId}
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            setPage(1);
            reload();
            reloadAccounts();
          }}
        />
      )}
    </div>
  );
}
