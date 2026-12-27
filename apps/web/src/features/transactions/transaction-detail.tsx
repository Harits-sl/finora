'use client';

import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/features/account-security/session-display';
import { LoadingText } from '@/features/finance/components';
import { useLoad } from '@/features/finance/use-api';
import { accountsApi, categoriesApi, transactionsApi } from '@/lib/finance-api';
import { formatMoney } from '@/lib/money';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EditTransactionDialog } from './edit-transaction';
import { BackLink, EntryDetail, EntryError } from './entry-detail';
import { DetailRow, referenceName } from './shared';
import { TransactionFormDialog } from './transaction-form';

export function TransactionDetail({ id, timeZone }: { id: string; timeZone: string }) {
  const router = useRouter();
  const [open, setOpen] = useState<'edit' | 'correct'>();
  const [state, reload] = useLoad(() => transactionsApi.get(id), id);
  const [references] = useLoad(
    () => Promise.all([accountsApi.listAll(), categoriesApi.list()]),
    'references',
  );
  const back = <BackLink href="/transactions">Semua transaksi</BackLink>;

  if (state.kind === 'loading') return <LoadingText>Memuat transaksi…</LoadingText>;
  if (state.kind === 'error') {
    return (
      <EntryError
        error={state.error}
        back={back}
        missing="Transaksi tidak ditemukan."
        onRetry={reload}
      />
    );
  }
  const item = state.data;
  const sign = item.type === 'INCOME' ? '+' : '−';

  return (
    <>
      <EntryDetail
        id={item.id}
        noun="transaksi"
        title={item.type === 'INCOME' ? 'Pemasukan' : 'Pengeluaran'}
        amount={`${sign}${formatMoney(item.amount, item.currencyCode)}`}
        reversal={item.reversal}
        timeZone={timeZone}
        back={back}
        rows={
          <>
            <DetailRow label="Rekening">{referenceName(item.account)}</DetailRow>
            <DetailRow label="Kategori">{referenceName(item.category)}</DetailRow>
            <DetailRow label="Waktu">{formatDateTime(item.occurredAt, timeZone)}</DetailRow>
            <DetailRow label="Catatan">{item.note ?? '—'}</DetailRow>
          </>
        }
        extraActions={
          <Button variant="outline" onClick={() => setOpen('edit')}>
            Ubah kategori/catatan
          </Button>
        }
        reverse={(reason) => transactionsApi.reverse(item.id, reason)}
        onReversed={reload}
        onCorrect={() => setOpen('correct')}
      />
      {open === 'edit' && references.kind === 'ready' && (
        <EditTransactionDialog
          transaction={item}
          categories={references.data[1]}
          onClose={() => setOpen(undefined)}
          onSaved={() => {
            setOpen(undefined);
            reload();
          }}
        />
      )}
      {open === 'correct' && references.kind === 'ready' && (
        <TransactionFormDialog
          accounts={references.data[0]}
          categories={references.data[1]}
          timeZone={timeZone}
          original={item}
          onClose={() => {
            setOpen(undefined);
            // Entri asli mungkin sudah dibatalkan walau penggantinya gagal.
            reload();
          }}
          onSaved={(created) => router.push(`/transactions/${created.id}`)}
        />
      )}
    </>
  );
}
