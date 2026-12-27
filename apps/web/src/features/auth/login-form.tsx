'use client';

import { ApiError } from '@/lib/api';
import { authApi } from '@/lib/auth-api';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { FormAlert, ResendVerificationButton, SubmitButton, TextField } from './components';
import { MESSAGES, formErrorsFromApi, type FormErrors } from './messages';
import { compactErrors, formText, validateEmail } from './validation';

/** Tujuan setelah login; area login dibuat di tahap 2.11 (DEC-052). */
export const AFTER_LOGIN_PATH = '/';

export function LoginForm({ notice }: { notice?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({ fields: {} });
  /** Email dari login yang gagal; akun belum terverifikasi tidak dibedakan (DEC-055). */
  const [failedEmail, setFailedEmail] = useState<string>();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = formText(data, 'email').trim();
    const password = formText(data, 'password');

    setFailedEmail(undefined);
    // Login hanya memeriksa isian wajib: kebijakan password berlaku saat password dibuat.
    const fields = compactErrors({
      email: email === '' ? 'Email wajib diisi.' : undefined,
      password: password === '' ? 'Password wajib diisi.' : undefined,
    });
    setErrors({ fields });
    if (Object.keys(fields).length > 0) return;

    setPending(true);
    try {
      await authApi.login({ email, password });
      router.replace(AFTER_LOGIN_PATH);
      router.refresh();
    } catch (error) {
      setPending(false);
      if (error instanceof ApiError && error.code === 'UNAUTHENTICATED') {
        // Login tidak memeriksa bentuk email, sedangkan kirim ulang memeriksanya.
        if (!validateEmail(email)) setFailedEmail(email);
        setErrors({ form: MESSAGES.invalidCredentials, fields: {} });
      } else {
        setErrors(formErrorsFromApi(error, ['email', 'password']));
      }
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {notice && !errors.form && <FormAlert variant="success">{notice}</FormAlert>}
      {errors.form && <FormAlert variant="error">{errors.form}</FormAlert>}
      {failedEmail && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">
            Baru mendaftar? Email harus diverifikasi sebelum bisa masuk.
          </p>
          <ResendVerificationButton key={failedEmail} email={failedEmail} />
        </div>
      )}
      <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-4">
        <TextField
          name="email"
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.fields.email}
        />
        <TextField
          name="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.fields.password}
        />
        <div className="flex justify-end">
          <Link
            href="/forgot-password"
            className="text-sm text-link underline-offset-4 hover:underline"
          >
            Lupa password?
          </Link>
        </div>
        <SubmitButton pending={pending}>{pending ? 'Memproses…' : 'Masuk'}</SubmitButton>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Belum punya akun?{' '}
        <Link href="/register" className="text-link underline-offset-4 hover:underline">
          Daftar
        </Link>
      </p>
    </div>
  );
}
