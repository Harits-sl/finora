'use client';

import { Dialog } from '@/components/ui/dialog';
import { FormAlert, SubmitButton } from '@/features/auth/components';
import { FormSelect, FormTextArea } from '@/features/finance/components';
import { useUnauthenticatedRedirect } from '@/features/finance/use-api';
import { transactionsApi } from '@/lib/finance-api';
import type { CategoryResponse, TransactionResponse } from '@finora/contracts';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { financeMessage, validateNote } from './messages';
import { referenceName } from './shared';

/** Hanya kategori dan catatan yang dapat diubah (DEC-024). */
export function EditTransactionDialog({
  transaction,
  categories,
  onClose,
  onSaved,
}: {
  transaction: TransactionResponse;
  categories: CategoryResponse[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const redirected = useUnauthenticatedRedirect();
  const [formError, setFormError] = useState<string>();
  const options = categories.filter(
    (c) => c.type === transaction.type && !c.isHidden && c.id !== transaction.category.id,
  );
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    defaultValues: { categoryId: transaction.category.id, note: transaction.note ?? '' },
  });

  async function save(values: { categoryId: string; note: string }) {
    setFormError(undefined);
    try {
      await transactionsApi.update(transaction.id, {
        // Kategori lama yang sudah dihapus tidak dikirim ulang (DEC-054).
        categoryId: values.categoryId === transaction.category.id ? undefined : values.categoryId,
        note: values.note.trim() || null,
      });
      onSaved();
    } catch (error) {
      if (!redirected(error)) setFormError(financeMessage(error));
    }
  }

  return (
    <Dialog title="Ubah kategori dan catatan" onClose={onClose}>
      {formError && <FormAlert variant="error">{formError}</FormAlert>}
      <form
        noValidate
        onSubmit={(event) => void handleSubmit(save)(event)}
        className="flex flex-col gap-4"
      >
        <FormSelect label="Kategori" {...register('categoryId')}>
          <option value={transaction.category.id}>{referenceName(transaction.category)}</option>
          {options.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </FormSelect>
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
