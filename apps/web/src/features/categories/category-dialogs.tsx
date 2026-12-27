'use client';

import { Dialog } from '@/components/ui/dialog';
import { FormAlert, SubmitButton } from '@/features/auth/components';
import { ConfirmDialog, FormTextField } from '@/features/finance/components';
import { generalMessage, useUnauthenticatedRedirect } from '@/features/finance/use-api';
import { ApiError } from '@/lib/api';
import { categoriesApi } from '@/lib/finance-api';
import {
  CATEGORY_ICONS,
  CATEGORY_NAME_MAX_LENGTH,
  NAME_PATTERN,
  type CategoryIcon,
  type CategoryResponse,
  type TransactionType,
} from '@finora/contracts';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ICONS } from './icons';

const NAME = new RegExp(NAME_PATTERN, 'u');
const NAME_MESSAGE = `Nama kategori wajib diisi, maksimal ${CATEGORY_NAME_MAX_LENGTH} karakter, tanpa emoji.`;

interface Values {
  name: string;
  /** `''` = tanpa ikon. */
  icon: CategoryIcon | '';
}

/** Tambah kategori bertipe `type`, atau ubah `category`. Tipe tidak dapat diubah. */
export function CategoryFormDialog({
  type,
  category,
  onClose,
  onSaved,
}: {
  type: TransactionType;
  category?: CategoryResponse;
  onClose: () => void;
  onSaved: () => void;
}) {
  const redirected = useUnauthenticatedRedirect();
  const [formError, setFormError] = useState<string>();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    defaultValues: { name: category?.name ?? '', icon: category?.icon ?? '' },
  });
  const kind = type === 'EXPENSE' ? 'pengeluaran' : 'pemasukan';

  async function save(values: Values) {
    setFormError(undefined);
    const body = { name: values.name.trim(), icon: values.icon || null };
    try {
      if (category) await categoriesApi.update(category.id, body);
      else await categoriesApi.create({ ...body, type });
      onSaved();
    } catch (error) {
      if (redirected(error)) return;
      if (error instanceof ApiError && error.code === 'CATEGORY_NAME_TAKEN') {
        setError('name', { message: 'Nama ini sudah dipakai kategori lain.' });
      } else if (error instanceof ApiError && error.fieldErrors.name) {
        setError('name', { message: NAME_MESSAGE });
      } else {
        setFormError(generalMessage(error));
      }
    }
  }

  return (
    <Dialog title={category ? 'Ubah kategori' : `Tambah kategori ${kind}`} onClose={onClose}>
      {formError && <FormAlert variant="error">{formError}</FormAlert>}
      <form
        noValidate
        onSubmit={(event) => void handleSubmit(save)(event)}
        className="flex flex-col gap-4"
      >
        <FormTextField
          label="Nama kategori"
          autoComplete="off"
          error={errors.name?.message}
          {...register('name', {
            validate: (value) => {
              const name = value.trim();
              return (
                (name !== '' && name.length <= CATEGORY_NAME_MAX_LENGTH && NAME.test(name)) ||
                NAME_MESSAGE
              );
            },
          })}
        />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Ikon</legend>
          <div className="flex flex-wrap gap-2">
            {(['', ...CATEGORY_ICONS] as const).map((value) => {
              const option = value === '' ? undefined : ICONS[value];
              const Icon = option?.icon;
              return (
                <label
                  key={value}
                  title={option?.label ?? 'Tanpa ikon'}
                  className="flex h-9 min-w-9 cursor-pointer items-center justify-center rounded-lg border border-border px-2 text-xs has-checked:border-ring has-checked:bg-accent has-checked:ring-3 has-checked:ring-ring/50 has-focus-visible:ring-3"
                >
                  <input type="radio" value={value} className="sr-only" {...register('icon')} />
                  {Icon ? <Icon aria-hidden="true" className="size-4" /> : 'Tanpa'}
                  <span className="sr-only">{option?.label ?? ' ikon'}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <SubmitButton pending={isSubmitting}>{isSubmitting ? 'Menyimpan…' : 'Simpan'}</SubmitButton>
      </form>
    </Dialog>
  );
}

export function DeleteCategoryDialog({
  category,
  onClose,
  onDeleted,
}: {
  category: CategoryResponse;
  onClose: () => void;
  onDeleted: () => void;
}) {
  return (
    <ConfirmDialog
      title={`Hapus kategori ${category.name}?`}
      description="Transaksi lama tetap menampilkan nama kategori ini, tetapi tidak bisa dipakai untuk transaksi baru."
      confirmLabel="Hapus kategori"
      action={() => categoriesApi.remove(category.id)}
      onClose={onClose}
      onDone={onDeleted}
    />
  );
}
