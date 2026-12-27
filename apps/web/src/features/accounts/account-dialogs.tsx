'use client';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { FormAlert, SubmitButton } from '@/features/auth/components';
import { MESSAGES } from '@/features/auth/messages';
import { ConfirmDialog, FormTextField } from '@/features/finance/components';
import { generalMessage, useUnauthenticatedRedirect } from '@/features/finance/use-api';
import { ApiError } from '@/lib/api';
import { accountsApi } from '@/lib/finance-api';
import { isZeroAmount, parseAmountInput } from '@/lib/money';
import {
  ACCOUNT_NAME_MAX_LENGTH,
  ACCOUNT_TYPES,
  NAME_PATTERN,
  type AccountResponse,
  type AccountType,
} from '@finora/contracts';
import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ACCOUNT_TYPE_LABELS } from './labels';

const NAME = new RegExp(NAME_PATTERN, 'u');
const NAME_MESSAGE = `Nama rekening wajib diisi, maksimal ${ACCOUNT_NAME_MAX_LENGTH} karakter, tanpa emoji.`;
const AMOUNT_MESSAGE =
  'Masukkan angka tidak negatif, misalnya 1500000 atau 1.500.000,50 (maksimal 4 desimal).';
const NOT_EMPTY_MESSAGE =
  'Saldo rekening belum nol. Kosongkan lebih dulu lewat transfer atau pengeluaran, lalu hapus.';

interface Values {
  name: string;
  type: AccountType;
  openingBalance: string;
}

/** Tambah (tanpa `account`) atau ubah rekening. Saldo awal hanya saat menambah (DEC-026). */
export function AccountFormDialog({
  account,
  onClose,
  onSaved,
}: {
  account?: AccountResponse;
  onClose: () => void;
  onSaved: () => void;
}) {
  const redirected = useUnauthenticatedRedirect();
  const typeId = useId();
  const [formError, setFormError] = useState<string>();
  /** Retry dengan isi yang sama memakai key yang sama (IB-17). */
  const attempt = useRef<{ key: string; body: string }>(undefined);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    defaultValues: {
      name: account?.name ?? '',
      type: account?.type ?? 'BANK',
      openingBalance: '',
    },
  });

  async function save({ name, type, openingBalance }: Values) {
    setFormError(undefined);
    try {
      if (account) {
        await accountsApi.update(account.id, { name: name.trim(), type });
      } else {
        const body = {
          name: name.trim(),
          type,
          openingBalance: parseAmountInput(openingBalance || '0'),
        };
        const serialized = JSON.stringify(body);
        if (attempt.current?.body !== serialized) {
          attempt.current = { key: crypto.randomUUID(), body: serialized };
        }
        await accountsApi.create(body, attempt.current.key);
      }
      onSaved();
    } catch (error) {
      if (redirected(error)) return;
      const fields = error instanceof ApiError ? error.fieldErrors : {};
      if (fields.name) setError('name', { message: NAME_MESSAGE });
      if (fields.openingBalance) setError('openingBalance', { message: AMOUNT_MESSAGE });
      if (!fields.name && !fields.openingBalance) {
        setFormError(
          error instanceof ApiError && error.code === 'NOT_FOUND'
            ? 'Rekening tidak ditemukan. Muat ulang halaman.'
            : generalMessage(error),
        );
      }
    }
  }

  return (
    <Dialog title={account ? 'Ubah rekening' : 'Tambah rekening'} onClose={onClose}>
      {formError && <FormAlert variant="error">{formError}</FormAlert>}
      <form
        noValidate
        onSubmit={(event) => void handleSubmit(save)(event)}
        className="flex flex-col gap-4"
      >
        <FormTextField
          label="Nama rekening"
          autoComplete="off"
          error={errors.name?.message}
          {...register('name', {
            validate: (value) => {
              const name = value.trim();
              return (
                (name !== '' && name.length <= ACCOUNT_NAME_MAX_LENGTH && NAME.test(name)) ||
                NAME_MESSAGE
              );
            },
          })}
        />
        <Field>
          <FieldLabel htmlFor={typeId}>Tipe</FieldLabel>
          <select
            id={typeId}
            className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            {...register('type')}
          >
            {ACCOUNT_TYPES.map((type) => (
              <option key={type} value={type}>
                {ACCOUNT_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
          {errors.type && <FieldError>{MESSAGES.unexpected}</FieldError>}
        </Field>
        {!account && (
          <FormTextField
            label="Saldo awal"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            description="Tidak dapat diubah setelah rekening dibuat; kesalahan dikoreksi lewat transaksi biasa."
            error={errors.openingBalance?.message}
            {...register('openingBalance', {
              validate: (value) =>
                value.trim() === '' || parseAmountInput(value) !== undefined || AMOUNT_MESSAGE,
            })}
          />
        )}
        <SubmitButton pending={isSubmitting}>{isSubmitting ? 'Menyimpan…' : 'Simpan'}</SubmitButton>
      </form>
    </Dialog>
  );
}

/** Soft delete hanya untuk rekening bersaldo nol (DEC-032); server tetap yang menentukan. */
export function DeleteAccountDialog({
  account,
  onClose,
  onDeleted,
}: {
  account: AccountResponse;
  onClose: () => void;
  onDeleted: () => void;
}) {
  return (
    <ConfirmDialog
      title={`Hapus ${account.name}?`}
      description="Riwayatnya tetap tersimpan, tetapi rekening ini tidak bisa dipakai untuk transaksi baru."
      confirmLabel="Hapus rekening"
      blocked={isZeroAmount(account.balance) ? undefined : NOT_EMPTY_MESSAGE}
      blockedActions={
        <>
          <Button variant="outline" asChild>
            <Link href={`/transactions?new=1&accountId=${account.id}`}>Catat pengeluaran</Link>
          </Button>
          <Button asChild>
            <Link href={`/transactions/transfers?new=1&from=${account.id}`}>Buat transfer</Link>
          </Button>
        </>
      }
      action={() => accountsApi.remove(account.id)}
      describeError={(error) =>
        error instanceof ApiError && error.code === 'ACCOUNT_BALANCE_NOT_ZERO'
          ? NOT_EMPTY_MESSAGE
          : undefined
      }
      onClose={onClose}
      onDone={onDeleted}
    />
  );
}
