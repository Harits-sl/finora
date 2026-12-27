'use client';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { FormAlert } from '@/features/auth/components';
import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { generalMessage, useUnauthenticatedRedirect } from './use-api';

/** Field teks untuk React Hook Form: sebarkan hasil `register(...)` sebagai props. */
export function FormTextField({
  label,
  error,
  description,
  ...input
}: ComponentProps<'input'> & { label: string; error?: string; description?: string }) {
  const id = useId();
  const describedBy = [error && `${id}-error`, description && `${id}-description`]
    .filter(Boolean)
    .join(' ');
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        {...input}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className="h-9"
      />
      {description && <FieldDescription id={`${id}-description`}>{description}</FieldDescription>}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </Field>
  );
}

const CONTROL =
  'w-full rounded-lg border border-input bg-card px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive disabled:opacity-50';

export function FormSelect({
  label,
  error,
  description,
  children,
  ...select
}: ComponentProps<'select'> & { label: string; error?: string; description?: string }) {
  const id = useId();
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <select
        {...select}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`h-9 ${CONTROL}`}
      >
        {children}
      </select>
      {description && <FieldDescription>{description}</FieldDescription>}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </Field>
  );
}

export function FormTextArea({
  label,
  error,
  ...textarea
}: ComponentProps<'textarea'> & { label: string; error?: string }) {
  const id = useId();
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <textarea
        rows={3}
        {...textarea}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`py-2 read-only:opacity-60 ${CONTROL}`}
      />
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </Field>
  );
}

export function LoadingText({ children }: { children: string }) {
  return (
    <p role="status" className="text-sm text-muted-foreground">
      {children}
    </p>
  );
}

export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      <FormAlert variant="error">{generalMessage(error)}</FormAlert>
      <Button variant="outline" className="self-start" onClick={onRetry}>
        Muat ulang
      </Button>
    </div>
  );
}

export function Pager({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="Halaman" className="flex items-center justify-between gap-3">
      <Button variant="outline" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Sebelumnya
      </Button>
      <span className="text-sm text-muted-foreground">
        Halaman {page} dari {totalPages}
      </span>
      <Button variant="outline" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
        Berikutnya
      </Button>
    </nav>
  );
}

/** Konfirmasi aksi yang menghapus sesuatu. `blocked` menjelaskan mengapa belum dapat dilakukan. */
export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  blocked,
  blockedActions,
  action,
  describeError,
  onClose,
  onDone,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  blocked?: string;
  /** Jalan keluar yang ditawarkan saat aksi diblokir. */
  blockedActions?: ReactNode;
  action: () => Promise<void>;
  describeError?: (error: unknown) => string | undefined;
  onClose: () => void;
  onDone: () => void;
}) {
  const redirected = useUnauthenticatedRedirect();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function confirm() {
    setPending(true);
    setError(undefined);
    try {
      await action();
      onDone();
    } catch (caught) {
      if (redirected(caught)) return;
      setPending(false);
      setError(describeError?.(caught) ?? generalMessage(caught));
    }
  }

  return (
    <Dialog title={title} description={blocked ?? description} onClose={onClose}>
      {error && <FormAlert variant="error">{error}</FormAlert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          {blocked ? 'Tutup' : 'Batal'}
        </Button>
        {blocked && blockedActions}
        {!blocked && (
          <Button variant="destructive" disabled={pending} onClick={() => void confirm()}>
            {confirmLabel}
          </Button>
        )}
      </div>
    </Dialog>
  );
}
