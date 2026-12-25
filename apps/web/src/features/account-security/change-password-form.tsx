'use client';

import { FormAlert, SubmitButton, TextField } from '@/features/auth/components';
import { formErrorsFromApi, isUnauthenticated, type FormErrors } from '@/features/auth/messages';
import { compactErrors, formText, validateNewPassword } from '@/features/auth/validation';
import { authApi } from '@/lib/auth-api';
import { PASSWORD_MIN_LENGTH } from '@finora/contracts';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

/**
 * Ganti password (DEC-047): session lain dicabut, session saat ini tetap. Password saat ini yang
 * salah dijawab API sebagai `errors.currentPassword`, bukan `401`.
 */
export function ChangePasswordForm({ email, onChanged }: { email: string; onChanged: () => void }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({ fields: {} });
  const [success, setSuccess] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const currentPassword = formText(data, 'currentPassword');
    const newPassword = formText(data, 'newPassword');

    setSuccess(false);
    const fields = compactErrors({
      currentPassword: currentPassword === '' ? 'Password saat ini wajib diisi.' : undefined,
      newPassword: validateNewPassword(newPassword, email),
    });
    setErrors({ fields });
    if (Object.keys(fields).length > 0) return;

    setPending(true);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      form.reset();
      setSuccess(true);
      onChanged();
    } catch (error) {
      if (isUnauthenticated(error)) {
        router.replace('/login');
        return;
      }
      setErrors(formErrorsFromApi(error, ['currentPassword', 'newPassword']));
    } finally {
      setPending(false);
    }
  }

  return (
    <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-4">
      {success && (
        <FormAlert variant="success">
          Password berhasil diganti. Perangkat lain telah dikeluarkan dari akun Anda.
        </FormAlert>
      )}
      {errors.form && <FormAlert variant="error">{errors.form}</FormAlert>}
      <TextField
        name="currentPassword"
        label="Password saat ini"
        type="password"
        autoComplete="current-password"
        error={errors.fields.currentPassword}
      />
      <TextField
        name="newPassword"
        label="Password baru"
        type="password"
        autoComplete="new-password"
        description={`Minimal ${PASSWORD_MIN_LENGTH} karakter. Perangkat lain akan dikeluarkan.`}
        error={errors.fields.newPassword}
      />
      <div className="sm:self-start">
        <SubmitButton pending={pending}>{pending ? 'Memproses…' : 'Ganti password'}</SubmitButton>
      </div>
    </form>
  );
}
