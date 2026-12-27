'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { LoadError, LoadingText, Pager } from '@/features/finance/components';
import { useLoad } from '@/features/finance/use-api';
import { accountsApi } from '@/lib/finance-api';
import { formatMoney } from '@/lib/money';
import type { AccountResponse } from '@finora/contracts';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { AccountFormDialog, DeleteAccountDialog } from './account-dialogs';
import { ACCOUNT_TYPE_ICONS, ACCOUNT_TYPE_LABELS } from './labels';

type Open = { kind: 'create' } | { kind: 'edit' | 'delete'; account: AccountResponse };

export function AccountsView() {
  const [page, setPage] = useState(1);
  const [state, reload] = useLoad(() => accountsApi.list(page), String(page));
  const [open, setOpen] = useState<Open>();

  function saved() {
    setOpen(undefined);
    reload();
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Rekening</h1>
        <Button size="lg" onClick={() => setOpen({ kind: 'create' })}>
          <Plus aria-hidden="true" />
          Tambah rekening
        </Button>
      </div>

      {state.kind === 'loading' && <LoadingText>Memuat rekening…</LoadingText>}
      {state.kind === 'error' && <LoadError error={state.error} onRetry={reload} />}
      {state.kind === 'ready' && state.data.meta.totalItems === 0 && (
        <Card>
          <CardContent className="text-sm text-muted-foreground">
            Belum ada rekening. Tambahkan rekening pertama Anda untuk mulai mencatat keuangan.
          </CardContent>
        </Card>
      )}
      {state.kind === 'ready' && state.data.meta.totalItems > 0 && (
        <>
          <Card>
            <CardContent className="flex flex-col gap-1">
              <h2 className="text-sm text-muted-foreground">Total saldo</h2>
              {state.data.meta.totals.map((total) => (
                <p key={total.currencyCode} className="text-2xl font-semibold tabular-nums">
                  {formatMoney(total.balance, total.currencyCode)}
                </p>
              ))}
            </CardContent>
          </Card>
          <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
            {state.data.data.map((account) => {
              const Icon = ACCOUNT_TYPE_ICONS[account.type];
              return (
                <li
                  key={account.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Icon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <Link
                        href={`/accounts/${account.id}`}
                        className="block truncate font-medium text-link underline-offset-4 hover:underline"
                      >
                        {account.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {ACCOUNT_TYPE_LABELS[account.type]}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="mr-auto font-semibold tabular-nums">
                      {formatMoney(account.balance, account.currencyCode)}
                    </span>
                    <Button
                      variant="outline"
                      aria-label={`Ubah ${account.name}`}
                      onClick={() => setOpen({ kind: 'edit', account })}
                    >
                      Ubah
                    </Button>
                    <Button
                      variant="outline"
                      aria-label={`Hapus ${account.name}`}
                      onClick={() => setOpen({ kind: 'delete', account })}
                    >
                      Hapus
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
          <Pager page={page} totalPages={state.data.meta.totalPages} onChange={setPage} />
        </>
      )}

      {open?.kind === 'create' && (
        <AccountFormDialog
          onClose={() => setOpen(undefined)}
          onSaved={() => {
            setPage(1);
            saved();
          }}
        />
      )}
      {open?.kind === 'edit' && (
        <AccountFormDialog
          account={open.account}
          onClose={() => setOpen(undefined)}
          onSaved={saved}
        />
      )}
      {open?.kind === 'delete' && (
        <DeleteAccountDialog
          account={open.account}
          onClose={() => setOpen(undefined)}
          onDeleted={() => {
            // Halaman terakhir bisa menjadi kosong setelah penghapusan.
            setPage(1);
            saved();
          }}
        />
      )}
    </div>
  );
}
