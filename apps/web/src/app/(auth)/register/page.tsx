import { RegisterForm } from '@/features/auth/register-form';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Daftar — FINORA' };

/** Judul kartu diatur form: "Daftar", lalu "Cek email Anda" setelah registrasi diterima. */
export default function RegisterPage() {
  return <RegisterForm />;
}
