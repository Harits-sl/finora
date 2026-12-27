'use client';

import { Dialog } from '@/components/ui/dialog';
import { FormAlert, SubmitButton } from '@/features/auth/components';
import { FormSelect, FormTextArea, FormTextField } from '@/features/finance/components';
import { fromLocalInput, toLocalInput } from '@/lib/datetime';
import { transactionsApi } from '@/lib/finance-api';
import { formatMoney, parseAmountInput } from '@/lib/money';
import type {
  AccountResponse,
  CategoryResponse,
  TransactionResponse,
  TransactionType,
} from '@finora/contracts';
import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import {
  FIELD_MESSAGES,
  toAmountInput,
  validateAmount,
  validateNote,
  validateReason,
} from './messages';
import { useEntrySubmit } from './use-entry-submit';

interface Values {
  type: TransactionType;
  accountId: string;
  categoryId: string;
  amount: string;
  occurredAt: string;
  note: string;
}

/** Kategori yang dapat dipakai untuk transaksi baru bertipe `type`. */
function available(categories: CategoryResponse[], type: TransactionType) {
  return categories.filter((category) => category.type === type && !category.isHidden);
}

/** "Lainnya" menjadi default (DEC-040). */
function defaultCategory(categories: CategoryResponse[], type: TransactionType) {
  return available(categories, type).find((c) => c.systemKey === `OTHER_${type}`)?.id ?? '';
}

/** Transaksi baru, atau pengganti `original` (koreksi). */
export function TransactionFormDialog({
  accounts,
  categories,
  timeZone,
  original,
  initialAccountId,
  onClose,
  onSaved,
}: {
  accounts: AccountResponse[];
  categories: CategoryResponse[];
  timeZone: string;
  original?: TransactionResponse;
  initialAccountId?: string;
  onClose: () => void;
  onSaved: (created: TransactionResponse) => void;
}) {
  const { draft, reversed, formError, submit } = useEntrySubmit<Values & { reason: string }>(
    original && {
      id: original.id,
      reversed: original.reversal !== null,
      reverse: (reason) => transactionsApi.reverse(original.id, reason),
      current: () => transactionsApi.get(original.id),
    },
  );
  const [now] = useState(() => toLocalInput(new Date(), timeZone));
  const initialTime = original ? toLocalInput(new Date(original.occurredAt), timeZone) : now;
  const usable = (id: string | undefined, list: { id: string }[]) =>
    list.some((item) => item.id === id) ? id : undefined;

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Values & { reason: string }>({
    defaultValues: draft?.values ?? {
      type: original?.type ?? 'EXPENSE',
      accountId:
        usable(original?.account.id ?? initialAccountId, accounts) ?? accounts[0]?.id ?? '',
      categoryId: original
        ? (usable(original.category.id, available(categories, original.type)) ?? '')
        : defaultCategory(categories, 'EXPENSE'),
      amount: original ? toAmountInput(original.amount) : '',
      occurredAt: initialTime,
      note: original?.note ?? '',
      reason: original?.reversal?.reason ?? '',
    },
  });
  const [type, accountId] = useWatch({ control, name: ['type', 'accountId'] });
  const account = accounts.find((item) => item.id === accountId);

  // Setelah render, agar opsi kategori tipe baru sudah ada saat nilainya diisi.
  const previousType = useRef(type);
  useEffect(() => {
    if (previousType.current === type) return;
    previousType.current = type;
    setValue('categoryId', defaultCategory(categories, type));
  }, [type, categories, setValue]);

  async function save(values: Values & { reason: string }) {
    const body = {
      type: values.type,
      accountId: values.accountId,
      categoryId: values.categoryId,
      amount: parseAmountInput(values.amount) ?? '',
      // Tidak diubah: transaksi baru memakai waktu server, pengganti memakai waktu asli (DEC-044).
      occurredAt:
        values.occurredAt === initialTime
          ? original?.occurredAt
          : fromLocalInput(values.occurredAt, timeZone),
      note: values.note.trim() || null,
    };
    const created = await submit(
      values,
      original?.reversal?.reason ?? values.reason.trim(),
      body,
      (key) => transactionsApi.create(body, key),
      (error) => {
        const fields = (['amount', 'occurredAt', 'note'] as const).filter(
          (field) => error.fieldErrors[field],
        );
        for (const field of fields) setError(field, { message: FIELD_MESSAGES[field] });
        if (error.fieldErrors.reason) setError('reason', { message: FIELD_MESSAGES.reason });
        return fields.length > 0 || Boolean(error.fieldErrors.reason);
      },
    );
    if (created) onSaved(created);
  }

  return (
    <Dialog
      title={original ? 'Koreksi transaksi' : 'Tambah transaksi'}
      description={
        original
          ? 'Transaksi lama dibatalkan, lalu transaksi pengganti dibuat. Keduanya tetap tercatat.'
          : undefined
      }
      onClose={onClose}
    >
      {formError && <FormAlert variant="error">{formError}</FormAlert>}
      <form
        noValidate
        onSubmit={(event) => void handleSubmit(save)(event)}
        className="flex flex-col gap-4"
      >
        {original && (
          <FormTextArea
            label="Alasan koreksi"
            readOnly={reversed}
            error={errors.reason?.message}
            {...register('reason', { validate: (v) => reversed || validateReason(v) })}
          />
        )}
        <FormSelect label="Tipe" {...register('type')}>
          <option value="EXPENSE">Pengeluaran</option>
          <option value="INCOME">Pemasukan</option>
        </FormSelect>
        <FormSelect
          label="Rekening"
          description={account && `Saldo: ${formatMoney(account.balance, account.currencyCode)}`}
          error={errors.accountId?.message}
          {...register('accountId', { required: 'Pilih rekening.' })}
        >
          {accounts.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </FormSelect>
        <FormSelect
          label="Kategori"
          error={errors.categoryId?.message}
          {...register('categoryId', { required: 'Pilih kategori.' })}
        >
          <option value="">Pilih kategori</option>
          {available(categories, type).map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </FormSelect>
        <FormTextField
          label="Nominal"
          inputMode="decimal"
          autoComplete="off"
          error={errors.amount?.message}
          {...register('amount', { validate: validateAmount })}
        />
        <FormTextField
          label="Tanggal dan waktu"
          type="datetime-local"
          max={now}
          error={errors.occurredAt?.message}
          {...register('occurredAt', {
            validate: (v) =>
              (v !== '' && (v === initialTime || v <= toLocalInput(new Date(), timeZone))) ||
              FIELD_MESSAGES.occurredAt,
          })}
        />
        <FormTextArea
          label="Catatan (opsional)"
          error={errors.note?.message}
          {...register('note', { validate: validateNote })}
        />
        <SubmitButton pending={isSubmitting}>{isSubmitting ? 'Menyimpan…' : 'Simpan'}</SubmitButton>
      </form>
    </Dialog>
  );
}
