'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatDateTime } from '@/features/account-security/session-display';
import {
  FormSelect,
  FormTextField,
  LoadError,
  LoadingText,
  Pager,
} from '@/features/finance/components';
import { useLoad } from '@/features/finance/use-api';
import {
  accountsApi,
  categoriesApi,
  transactionsApi,
  type TransactionFilters,
} from '@/lib/finance-api';
import { formatMoney } from '@/lib/money';
import { SEARCH_MAX_LENGTH } from '@finora/contracts';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { referenceName, ReversedBadge, TransactionTabs } from './shared';
import { TransactionFormDialog } from './transaction-form';

const EMPTY: Required<TransactionFilters> = {
  dateFrom: '',
  dateTo: '',
  type: '',
  accountId: '',
  categoryId: '',
  search: '',
};

export function TransactionsView({
  timeZone,
  openForm = false,
  initialAccountId,
}: {
  timeZone: string;
  openForm?: boolean;
  initialAccountId?: string;
}) {
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState(EMPTY);
  const [creating, setCreating] = useState(openForm);
  const [references, reloadReferences] = useLoad(
    () => Promise.all([accountsApi.listAll(), categoriesApi.list()]),
    'references',
  );
  const [state, reload] = useLoad(
    () => transactionsApi.list(page, filters),
    JSON.stringify([page, filters]),
  );
  const {
    register,
    handleSubmit,
    reset,
    getValues,
    formState: { errors },
  } = useForm({ defaultValues: EMPTY });
  const filtered = Object.values(filters).some(Boolean);
  const [accounts, categories] = references.kind === 'ready' ? references.data : [[], []];

  function apply(values: Required<TransactionFilters>) {
    setPage(1);
    setFilters({ ...values, search: values.search.trim() });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Transaksi</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="lg" asChild>
            <Link href="/transactions/transfers?new=1">Transfer</Link>
          </Button>
          <Button size="lg" disabled={accounts.length === 0} onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" />
            Tambah transaksi
          </Button>
        </div>
      </div>
      <TransactionTabs />

      {references.kind === 'error' && (
        <LoadError error={references.error} onRetry={reloadReferences} />
      )}
      {references.kind === 'ready' && accounts.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Anda belum punya rekening.{' '}
          <Link href="/accounts" className="text-link underline-offset-4 hover:underline">
            Tambahkan rekening
          </Link>{' '}
          untuk mulai mencatat transaksi.
        </p>
      )}

      <details className="rounded-xl border border-border bg-card p-4">
        <summary className="cursor-pointer text-sm font-medium">
          Cari dan filter{filtered && ' (aktif)'}
        </summary>
        <form
          noValidate
          onSubmit={(event) => void handleSubmit(apply)(event)}
          className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          <FormTextField
            label="Cari catatan"
            maxLength={SEARCH_MAX_LENGTH}
            {...register('search')}
          />
          <FormTextField label="Dari tanggal" type="date" {...register('dateFrom')} />
          <FormTextField
            label="Sampai tanggal"
            type="date"
            error={errors.dateTo?.message}
            {...register('dateTo', {
              validate: (to) =>
                !to ||
                !getValues('dateFrom') ||
                getValues('dateFrom') <= to ||
                'Tanggal akhir tidak boleh sebelum tanggal awal.',
            })}
          />
          <FormSelect label="Filter tipe" {...register('type')}>
            <option value="">Semua tipe</option>
            <option value="EXPENSE">Pengeluaran</option>
            <option value="INCOME">Pemasukan</option>
          </FormSelect>
          <FormSelect label="Filter rekening" {...register('accountId')}>
            <option value="">Semua rekening</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </FormSelect>
          <FormSelect label="Filter kategori" {...register('categoryId')}>
            <option value="">Semua kategori</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name} ({category.type === 'EXPENSE' ? 'keluar' : 'masuk'})
              </option>
            ))}
          </FormSelect>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
            <Button type="submit">Terapkan</Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                reset(EMPTY);
                apply(EMPTY);
              }}
            >
              Hapus filter
            </Button>
          </div>
        </form>
      </details>

      {state.kind === 'loading' && <LoadingText>Memuat transaksi…</LoadingText>}
      {state.kind === 'error' && <LoadError error={state.error} onRetry={reload} />}
      {state.kind === 'ready' && state.data.data.length === 0 && (
        <Card>
          <CardContent className="text-sm text-muted-foreground">
            {filtered ? 'Tidak ada transaksi yang cocok dengan filter.' : 'Belum ada transaksi.'}
          </CardContent>
        </Card>
      )}
      {state.kind === 'ready' && state.data.data.length > 0 && (
        <>
          <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
            {state.data.data.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/transactions/${item.id}`}
                  className="flex items-center justify-between gap-3 p-4 hover:bg-accent"
                >
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      {referenceName(item.category)}
                      {item.reversal && <ReversedBadge />}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {referenceName(item.account)} · {formatDateTime(item.occurredAt, timeZone)}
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
                    {item.type === 'INCOME' ? '+' : '−'}
                    {formatMoney(item.amount, item.currencyCode)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Pager page={page} totalPages={state.data.meta.totalPages} onChange={setPage} />
        </>
      )}

      {creating && accounts.length > 0 && (
        <TransactionFormDialog
          accounts={accounts}
          categories={categories}
          timeZone={timeZone}
          initialAccountId={initialAccountId}
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            setPage(1);
            reload();
            reloadReferences();
          }}
        />
      )}
    </div>
  );
}
