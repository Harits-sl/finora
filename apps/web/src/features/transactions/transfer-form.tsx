'use client';

import { Dialog } from '@/components/ui/dialog';
import { FormAlert, SubmitButton } from '@/features/auth/components';
import { FormSelect, FormTextArea, FormTextField } from '@/features/finance/components';
import { fromLocalInput, toLocalInput } from '@/lib/datetime';
import { transfersApi } from '@/lib/finance-api';
import { formatMoney, parseAmountInput } from '@/lib/money';
import type { AccountResponse, TransferResponse } from '@finora/contracts';
import { useState } from 'react';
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
  fromAccountId: string;
  toAccountId: string;
  amount: string;
  occurredAt: string;
  note: string;
  reason: string;
}

/** Transfer baru, atau pengganti `original` (koreksi). */
export function TransferFormDialog({
  accounts,
  timeZone,
  original,
  initialFromId,
  onClose,
  onSaved,
}: {
  accounts: AccountResponse[];
  timeZone: string;
  original?: TransferResponse;
  initialFromId?: string;
  onClose: () => void;
  onSaved: (created: TransferResponse) => void;
}) {
  const { draft, reversed, formError, submit } = useEntrySubmit<Values>(
    original && {
      id: original.id,
      reversed: original.reversal !== null,
      reverse: (reason) => transfersApi.reverse(original.id, reason),
      current: () => transfersApi.get(original.id),
    },
  );
  const [now] = useState(() => toLocalInput(new Date(), timeZone));
  const initialTime = original ? toLocalInput(new Date(original.occurredAt), timeZone) : now;
  const usable = (id: string | undefined) =>
    accounts.some((item) => item.id === id) ? id : undefined;
  const initialFrom = usable(original?.fromAccount.id ?? initialFromId) ?? accounts[0]?.id ?? '';

  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    defaultValues: draft?.values ?? {
      fromAccountId: initialFrom,
      toAccountId:
        usable(original?.toAccount.id) ??
        accounts.find((item) => item.id !== initialFrom)?.id ??
        '',
      amount: original ? toAmountInput(original.amount) : '',
      occurredAt: initialTime,
      note: original?.note ?? '',
      reason: original?.reversal?.reason ?? '',
    },
  });
  const fromId = useWatch({ control, name: 'fromAccountId' });
  const from = accounts.find((item) => item.id === fromId);

  async function save(values: Values) {
    const body = {
      fromAccountId: values.fromAccountId,
      toAccountId: values.toAccountId,
      amount: parseAmountInput(values.amount) ?? '',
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
      (key) => transfersApi.create(body, key),
      (error) => {
        const fields = (['amount', 'occurredAt', 'note', 'toAccountId', 'reason'] as const).filter(
          (field) => error.fieldErrors[field],
        );
        for (const field of fields) setError(field, { message: FIELD_MESSAGES[field] });
        return fields.length > 0;
      },
    );
    if (created) onSaved(created);
  }

  const options = accounts.map((item) => (
    <option key={item.id} value={item.id}>
      {item.name}
    </option>
  ));

  return (
    <Dialog
      title={original ? 'Koreksi transfer' : 'Transfer antar rekening'}
      description={
        original
          ? 'Transfer lama dibatalkan, lalu transfer pengganti dibuat. Keduanya tetap tercatat.'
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
        <FormSelect
          label="Dari rekening"
          description={from && `Saldo tersedia: ${formatMoney(from.balance, from.currencyCode)}`}
          {...register('fromAccountId', { required: true })}
        >
          {options}
        </FormSelect>
        <FormSelect
          label="Ke rekening"
          error={errors.toAccountId?.message}
          {...register('toAccountId', {
            validate: (v, all) =>
              (v !== '' && v !== all.fromAccountId) || FIELD_MESSAGES.toAccountId,
          })}
        >
          {options}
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
