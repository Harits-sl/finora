'use client';

import { authApi } from '@/lib/auth-api';
import { PASSWORD_MIN_LENGTH } from '@finora/contracts';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import {
  AuthCard,
  FormAlert,
  ResendVerificationButton,
  SubmitButton,
  TextField,
} from './components';
import { formErrorsFromApi, type FormErrors } from './messages';
import {
  compactErrors,
  formText,
  validateDisplayName,
  validateEmail,
  validateNewPassword,
} from './validation';

const FIELDS = ['displayName', 'email', 'password'] as const;

export function RegisterForm() {
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({ fields: {} });
  /** Diisi setelah registrasi diterima; menampilkan "Cek email Anda" (DEC-035, DEC-049). */
  const [registeredEmail, setRegisteredEmail] = useState<string>();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const displayName = formText(data, 'displayName');
    const email = formText(data, 'email').trim();
    const password = formText(data, 'password');

    const fields = compactErrors({
      displayName: validateDisplayName(displayName),
      email: validateEmail(email),
      password: validateNewPassword(password, email),
    });
    setErrors({ fields });
    if (Object.keys(fields).length > 0) return;

    setPending(true);
    try {
      await authApi.register({ displayName: displayName.trim(), email, password });
      setRegisteredEmail(email);
    } catch (error) {
      setErrors(formErrorsFromApi(error, FIELDS));
    } finally {
      setPending(false);
    }
  }

  if (registeredEmail !== undefined) {
    return <CheckEmail email={registeredEmail} />;
  }

  return (
    <AuthCard title="Daftar" description="Buat akun untuk mulai mengelola keuangan Anda.">
      {errors.form && <FormAlert variant="error">{errors.form}</FormAlert>}
      <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-4">
        <TextField
          name="displayName"
          label="Nama tampilan"
          autoComplete="name"
          error={errors.fields.displayName}
        />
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
          autoComplete="new-password"
          description={`Minimal ${PASSWORD_MIN_LENGTH} karakter.`}
          error={errors.fields.password}
        />
        <SubmitButton pending={pending}>{pending ? 'Memproses…' : 'Daftar'}</SubmitButton>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Sudah punya akun?{' '}
        <Link href="/login" className="text-link underline-offset-4 hover:underline">
          Masuk
        </Link>
      </p>
    </AuthCard>
  );
}

/**
 * Respons registrasi sama untuk email baru maupun terdaftar (DEC-049), sehingga teks ini tidak
 * menyatakan bahwa akun baru dibuat.
 */
function CheckEmail({ email }: { email: string }) {
  return (
    <AuthCard title="Cek email Anda">
      <p className="text-sm text-muted-foreground">
        Kami mengirim email ke <strong className="text-foreground">{email}</strong>. Buka tautan di
        dalamnya untuk memverifikasi email, lalu masuk. Tautan berlaku 24 jam.
      </p>
      <ResendVerificationButton email={email} />
      <p className="text-center text-sm text-muted-foreground">
        <Link href="/login" className="text-link underline-offset-4 hover:underline">
          Kembali ke halaman masuk
        </Link>
      </p>
    </AuthCard>
  );
}
