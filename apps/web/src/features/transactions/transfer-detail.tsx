'use client';

import { formatDateTime } from '@/features/account-security/session-display';
import { LoadingText } from '@/features/finance/components';
import { useLoad } from '@/features/finance/use-api';
import { accountsApi, transfersApi } from '@/lib/finance-api';
import { formatMoney } from '@/lib/money';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BackLink, EntryDetail, EntryError } from './entry-detail';
import { DetailRow, referenceName } from './shared';
import { TransferFormDialog } from './transfer-form';

export function TransferDetail({ id, timeZone }: { id: string; timeZone: string }) {
  const router = useRouter();
  const [correcting, setCorrecting] = useState(false);
  const [state, reload] = useLoad(() => transfersApi.get(id), id);
  const [accounts] = useLoad(() => accountsApi.listAll(), 'accounts');
  const back = <BackLink href="/transactions/transfers">Semua transfer</BackLink>;

  if (state.kind === 'loading') return <LoadingText>Memuat transfer…</LoadingText>;
  if (state.kind === 'error') {
    return (
      <EntryError
        error={state.error}
        back={back}
        missing="Transfer tidak ditemukan."
        onRetry={reload}
      />
    );
  }
  const item = state.data;

  return (
    <>
      <EntryDetail
        id={item.id}
        noun="transfer"
        title="Transfer"
        amount={formatMoney(item.amount, item.currencyCode)}
        reversal={item.reversal}
        timeZone={timeZone}
        back={back}
        rows={
          <>
            <DetailRow label="Dari rekening">{referenceName(item.fromAccount)}</DetailRow>
            <DetailRow label="Ke rekening">{referenceName(item.toAccount)}</DetailRow>
            <DetailRow label="Waktu">{formatDateTime(item.occurredAt, timeZone)}</DetailRow>
            <DetailRow label="Catatan">{item.note ?? '—'}</DetailRow>
          </>
        }
        reverse={(reason) => transfersApi.reverse(item.id, reason)}
        onReversed={reload}
        onCorrect={() => setCorrecting(true)}
      />
      {correcting && accounts.kind === 'ready' && (
        <TransferFormDialog
          accounts={accounts.data}
          timeZone={timeZone}
          original={item}
          onClose={() => {
            setCorrecting(false);
            reload();
          }}
          onSaved={(created) => router.push(`/transactions/transfers/${created.id}`)}
        />
      )}
    </>
  );
}
