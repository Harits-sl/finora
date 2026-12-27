'use client';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { FormAlert, SubmitButton } from '@/features/auth/components';
import { FormTextArea } from '@/features/finance/components';
import { useUnauthenticatedRedirect } from '@/features/finance/use-api';
import type { ResourceReference } from '@finora/contracts';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { financeMessage, validateReason } from './messages';

const TABS = [
  { href: '/transactions', label: 'Pemasukan & pengeluaran' },
  { href: '/transactions/transfers', label: 'Transfer' },
  { href: '/transactions/categories', label: 'Kategori' },
];

export function TransactionTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Bagian transaksi" className="border-b border-border">
      <ul className="flex flex-wrap gap-x-4">
        {TABS.map((tab) => (
          <li key={tab.href}>
            <Link
              href={tab.href}
              aria-current={pathname === tab.href ? 'page' : undefined}
              className={cn(
                'block border-b-2 border-transparent py-2 text-sm font-medium text-muted-foreground hover:text-foreground',
                pathname === tab.href && 'border-primary text-foreground',
              )}
            >
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Data terhapus tetap menampilkan namanya dengan label teks (DEC-046). */
export function referenceName(reference: ResourceReference): string {
  return reference.isDeleted ? `${reference.name} (dihapus)` : reference.name;
}

export function ReversedBadge() {
  return (
    <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
      Dibatalkan
    </span>
  );
}

/** Pembatalan dengan alasan wajib; waktunya ditentukan server (DEC-044). */
export function ReverseDialog({
  title,
  reverse,
  onClose,
  onDone,
}: {
  title: string;
  reverse: (reason: string) => Promise<unknown>;
  onClose: () => void;
  onDone: () => void;
}) {
  const redirected = useUnauthenticatedRedirect();
  const [formError, setFormError] = useState<string>();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ reason: string }>({ defaultValues: { reason: '' } });

  async function save({ reason }: { reason: string }) {
    setFormError(undefined);
    try {
      await reverse(reason.trim());
      onDone();
    } catch (error) {
      if (!redirected(error)) setFormError(financeMessage(error));
    }
  }

  return (
    <Dialog
      title={title}
      description="Saldo rekening akan dikembalikan. Catatan aslinya tetap tersimpan dan pembatalan tidak dapat diurungkan."
      onClose={onClose}
    >
      {formError && <FormAlert variant="error">{formError}</FormAlert>}
      <form
        noValidate
        onSubmit={(event) => void handleSubmit(save)(event)}
        className="flex flex-col gap-4"
      >
        <FormTextArea
          label="Alasan pembatalan"
          error={errors.reason?.message}
          {...register('reason', { validate: validateReason })}
        />
        <SubmitButton pending={isSubmitting}>Ya, batalkan</SubmitButton>
        <Button type="button" variant="outline" onClick={onClose}>
          Kembali
        </Button>
      </form>
    </Dialog>
  );
}

export function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 py-3 sm:flex-row sm:gap-4">
      <dt className="shrink-0 text-sm text-muted-foreground sm:w-40">{label}</dt>
      <dd className="min-w-0 text-sm break-words whitespace-pre-line">{children}</dd>
    </div>
  );
}
