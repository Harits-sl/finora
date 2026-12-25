'use client';

import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { authApi } from '@/lib/auth-api';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FormAlert, SubmitButton, TextField, takeFragmentToken } from './components';
import { MESSAGES, SERVER_FIELD_MESSAGES, formErrorsFromApi, type FormErrors } from './messages';
import { VERIFIED_NOTICE } from './notices';
import { formText, validateEmail } from './validation';

type State =
  { kind: 'verifying' } | { kind: 'invalid' } | { kind: 'error'; message: string; token: string };

/**
 * Membaca token dari fragment, mengirim `confirm`, lalu mengarahkan ke login (wireframe
 * Authentication). Token tidak valid dan kedaluwarsa dijawab sama oleh API (DEC-050).
 */
export function VerifyEmail() {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: 'verifying' });
  // Token sekali pakai: StrictMode menjalankan effect dua kali di development.
  const started = useRef(false);

  async function confirm(token: string) {
    setState({ kind: 'verifying' });
    try {
      await authApi.confirmEmailVerification({ token });
      router.replace(`/login?notice=${VERIFIED_NOTICE}`);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'VALIDATION_ERROR') {
        setState({ kind: 'invalid' });
      } else {
        const message = formErrorsFromApi(error, []).form ?? MESSAGES.unexpected;
        setState({ kind: 'error', message, token });
      }
    }
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = takeFragmentToken();
    if (token === undefined) {
      // Hasil membaca URL (sistem eksternal) sekali saat mount; tidak dapat dihitung saat render
      // karena halaman dirender di server tanpa fragment.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState({ kind: 'invalid' });
      return;
    }
    void confirm(token);
    // Dijalankan sekali saat mount: token dibaca dari URL lalu dibuang.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (state.kind === 'verifying') {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Memverifikasi email Anda…
      </p>
    );
  }
  if (state.kind === 'error') {
    return (
      <div className="flex flex-col gap-4">
        <FormAlert variant="error">{state.message}</FormAlert>
        <Button size="lg" className="w-full" onClick={() => void confirm(state.token)}>
          Coba lagi
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <FormAlert variant="error">{SERVER_FIELD_MESSAGES.token}</FormAlert>
      <ResendVerificationForm />
      <p className="text-center text-sm text-muted-foreground">
        <Link href="/login" className="text-link underline-offset-4 hover:underline">
          Kembali ke halaman masuk
        </Link>
      </p>
    </div>
  );
}

/** Kirim ulang tautan verifikasi ke email yang diisi; konfirmasi netral (DEC-035). */
function ResendVerificationForm() {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({ fields: {} });

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = formText(new FormData(event.currentTarget), 'email').trim();
    const emailError = validateEmail(email);
    setErrors({ fields: emailError ? { email: emailError } : {} });
    if (emailError) return;

    setPending(true);
    try {
      await authApi.resendEmailVerification({ email });
      setSent(true);
    } catch (error) {
      setErrors(formErrorsFromApi(error, ['email']));
    } finally {
      setPending(false);
    }
  }

  if (sent) {
    return <FormAlert variant="success">{MESSAGES.verificationResent}</FormAlert>;
  }
  return (
    <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-4">
      {errors.form && <FormAlert variant="error">{errors.form}</FormAlert>}
      <p className="text-sm text-muted-foreground">
        Masukkan email Anda untuk menerima tautan verifikasi baru.
      </p>
      <TextField
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        error={errors.fields.email}
      />
      <SubmitButton pending={pending}>Kirim tautan baru</SubmitButton>
    </form>
  );
}
