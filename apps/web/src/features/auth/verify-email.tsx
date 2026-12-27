'use client';

import { ApiError } from '@/lib/api';
import { authApi } from '@/lib/auth-api';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FormAlert, SubmitButton, TextField, takeFragmentToken } from './components';
import { MESSAGES, SERVER_FIELD_MESSAGES, formErrorsFromApi, type FormErrors } from './messages';
import { VERIFIED_NOTICE } from './notices';
import { formText, validateEmail } from './validation';

type State = { kind: 'loading' } | { kind: 'invalid' } | { kind: 'ready'; token: string };

/**
 * Membaca token dari fragment, meminta password pendaftaran, lalu mengirim `confirm` dan
 * mengarahkan ke login (wireframe Authentication, DEC-056). Token tidak valid dan kedaluwarsa
 * dijawab sama oleh API (DEC-050).
 */
export function VerifyEmail() {
  const [state, setState] = useState<State>({ kind: 'loading' });
  // Token dibuang dari URL saat dibaca, sedangkan StrictMode menjalankan effect dua kali.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = takeFragmentToken();
    // Hasil membaca URL (sistem eksternal) sekali saat mount; tidak dapat dihitung saat render
    // karena halaman dirender di server tanpa fragment.
    setState(token === undefined ? { kind: 'invalid' } : { kind: 'ready', token });
  }, []);

  if (state.kind === 'loading') {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Memuat…
      </p>
    );
  }
  if (state.kind === 'ready') {
    return <ConfirmForm token={state.token} onInvalid={() => setState({ kind: 'invalid' })} />;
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

/** Password pendaftaran membuktikan bahwa pemilik tautan juga yang mendaftar (DEC-056). */
function ConfirmForm({ token, onInvalid }: { token: string; onInvalid: () => void }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({ fields: {} });

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = formText(new FormData(event.currentTarget), 'password');
    const fields: Record<string, string> =
      password === '' ? { password: 'Password wajib diisi.' } : {};
    setErrors({ fields });
    if (password === '') return;

    setPending(true);
    try {
      await authApi.confirmEmailVerification({ token, password });
      router.replace(`/login?notice=${VERIFIED_NOTICE}`);
    } catch (error) {
      setPending(false);
      const invalid = error instanceof ApiError && error.code === 'VALIDATION_ERROR';
      if (invalid && error.fieldErrors.token) {
        onInvalid();
      } else if (invalid && error.fieldErrors.password) {
        setErrors({ fields: { password: MESSAGES.wrongRegistrationPassword } });
      } else {
        setErrors(formErrorsFromApi(error, []));
      }
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {errors.form && <FormAlert variant="error">{errors.form}</FormAlert>}
      <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          Masukkan password yang Anda buat saat mendaftar.
        </p>
        <TextField
          name="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.fields.password}
        />
        <SubmitButton pending={pending}>{pending ? 'Memverifikasi…' : 'Verifikasi'}</SubmitButton>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        <Link href="/forgot-password" className="text-link underline-offset-4 hover:underline">
          Bukan Anda yang mendaftar, atau lupa password?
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
