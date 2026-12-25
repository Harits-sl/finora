'use client';

import { authApi } from '@/lib/auth-api';
import { PASSWORD_MIN_LENGTH } from '@finora/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FormAlert, SubmitButton, TextField, takeFragmentToken } from './components';
import { SERVER_FIELD_MESSAGES, formErrorsFromApi, type FormErrors } from './messages';
import { formText, validateNewPassword } from './validation';

export const RESET_NOTICE = 'password-reset';

/**
 * Token dibaca dari fragment (DEC-050). Password baru yang ditolak tidak memakai token, sehingga
 * pengguna dapat mencoba lagi; token tidak valid menampilkan tautan untuk meminta reset baru.
 */
export function ResetPasswordForm() {
  const router = useRouter();
  /** `undefined` = belum dibaca, `null` = tidak ada atau tidak valid. */
  const [token, setToken] = useState<string | null>();
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({ fields: {} });
  const read = useRef(false);

  useEffect(() => {
    if (read.current) return;
    read.current = true;
    setToken(takeFragmentToken() ?? null);
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    const newPassword = formText(new FormData(event.currentTarget), 'newPassword');
    // Email tidak diketahui di halaman ini; aturan "tidak sama dengan email" diperiksa server.
    const passwordError = validateNewPassword(newPassword, '');
    setErrors({ fields: passwordError ? { newPassword: passwordError } : {} });
    if (passwordError) return;

    setPending(true);
    try {
      await authApi.resetPassword({ token, newPassword });
      router.replace(`/login?notice=${RESET_NOTICE}`);
    } catch (error) {
      setPending(false);
      const formErrors = formErrorsFromApi(error, ['token', 'newPassword']);
      if (formErrors.fields.token !== undefined) {
        setToken(null);
        setErrors({ fields: {} });
      } else {
        setErrors(formErrors);
      }
    }
  }

  if (token === undefined) {
    return null;
  }
  if (token === null) {
    return (
      <div className="flex flex-col gap-4">
        <FormAlert variant="error">{SERVER_FIELD_MESSAGES.token}</FormAlert>
        <p className="text-center text-sm">
          <Link href="/forgot-password" className="text-link underline-offset-4 hover:underline">
            Minta tautan reset baru
          </Link>
        </p>
      </div>
    );
  }
  return (
    <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-4">
      {errors.form && <FormAlert variant="error">{errors.form}</FormAlert>}
      <p className="text-sm text-muted-foreground">
        Setelah password diganti, semua perangkat yang sedang masuk akan dikeluarkan.
      </p>
      <TextField
        name="newPassword"
        label="Password baru"
        type="password"
        autoComplete="new-password"
        description={`Minimal ${PASSWORD_MIN_LENGTH} karakter.`}
        error={errors.fields.newPassword}
      />
      <SubmitButton pending={pending}>
        {pending ? 'Memproses…' : 'Simpan password baru'}
      </SubmitButton>
    </form>
  );
}
