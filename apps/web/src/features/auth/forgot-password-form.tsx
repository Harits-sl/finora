'use client';

import { authApi } from '@/lib/auth-api';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { FormAlert, SubmitButton, TextField } from './components';
import { formErrorsFromApi, type FormErrors } from './messages';
import { formText, validateEmail } from './validation';

export function ForgotPasswordForm() {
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
      await authApi.forgotPassword({ email });
      setSent(true);
    } catch (error) {
      setErrors(formErrorsFromApi(error, ['email']));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {sent ? (
        // Konfirmasi netral: tidak mengungkap apakah email terdaftar (wireframe, DEC-049).
        <FormAlert variant="success">
          Jika email tersebut terdaftar, kami telah mengirim tautan untuk mengatur ulang password.
          Tautan berlaku 1 jam.
        </FormAlert>
      ) : (
        <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-4">
          {errors.form && <FormAlert variant="error">{errors.form}</FormAlert>}
          <TextField
            name="email"
            label="Email"
            type="email"
            autoComplete="email"
            error={errors.fields.email}
          />
          <SubmitButton pending={pending}>{pending ? 'Memproses…' : 'Kirim tautan'}</SubmitButton>
        </form>
      )}
      <p className="text-center text-sm text-muted-foreground">
        <Link href="/login" className="text-link underline-offset-4 hover:underline">
          Kembali ke halaman masuk
        </Link>
      </p>
    </div>
  );
}
