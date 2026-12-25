'use client';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { authApi } from '@/lib/auth-api';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { MESSAGES, formErrorsFromApi } from './messages';

export function AuthCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1 className="text-xl font-semibold">{title}</h1>
        </CardTitle>
        {description !== undefined && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">{children}</CardContent>
    </Card>
  );
}

/** Pesan status; selalu didampingi ikon dan teks agar warna bukan satu-satunya penanda. */
export function FormAlert({
  variant,
  children,
}: {
  variant: 'error' | 'success';
  children: ReactNode;
}) {
  const Icon = variant === 'error' ? CircleAlert : CircleCheck;
  return (
    <Alert
      variant={variant === 'error' ? 'destructive' : 'default'}
      role={variant === 'error' ? 'alert' : 'status'}
    >
      <Icon aria-hidden="true" />
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}

export function TextField({
  name,
  label,
  type = 'text',
  autoComplete,
  error,
  description,
  defaultValue,
}: {
  name: string;
  label: string;
  type?: 'text' | 'email' | 'password';
  autoComplete?: string;
  error?: string;
  description?: string;
  defaultValue?: string;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  const descriptionId = `${id}-description`;
  const describedBy = [error ? errorId : undefined, description ? descriptionId : undefined]
    .filter(Boolean)
    .join(' ');

  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        name={name}
        type={type}
        autoComplete={autoComplete}
        defaultValue={defaultValue}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className="h-9"
      />
      {description && <FieldDescription id={descriptionId}>{description}</FieldDescription>}
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </Field>
  );
}

export function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <Button type="submit" size="lg" className="w-full" disabled={pending} aria-busy={pending}>
      {children}
    </Button>
  );
}

/**
 * Kirim ulang email verifikasi (DEC-035). Konfirmasi netral: API tidak mengungkap apakah email
 * terdaftar atau sudah terverifikasi.
 */
export function ResendVerificationButton({ email }: { email: string }) {
  const [state, setState] = useState<'idle' | 'pending' | 'sent'>('idle');
  const [error, setError] = useState<string>();

  async function resend() {
    setState('pending');
    setError(undefined);
    try {
      await authApi.resendEmailVerification({ email });
      setState('sent');
    } catch (caught) {
      setError(formErrorsFromApi(caught, []).form);
      setState('idle');
    }
  }

  if (state === 'sent') {
    return <FormAlert variant="success">{MESSAGES.verificationResent}</FormAlert>;
  }
  return (
    <div className="flex flex-col gap-2">
      {error && <FormAlert variant="error">{error}</FormAlert>}
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="w-full"
        disabled={state === 'pending'}
        onClick={() => void resend()}
      >
        Kirim ulang email verifikasi
      </Button>
    </div>
  );
}

/** Membaca `token` dari fragment URL (DEC-050) lalu membuangnya dari address bar dan riwayat. */
export function takeFragmentToken(): string | undefined {
  const token = new URLSearchParams(window.location.hash.slice(1)).get('token');
  if (window.location.hash !== '') {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  return token ? token : undefined;
}
