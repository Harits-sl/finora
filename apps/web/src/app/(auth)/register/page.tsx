import { AuthCard } from '@/features/auth/components';
import { RegisterForm } from '@/features/auth/register-form';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Daftar — FINORA' };

export default function RegisterPage() {
  return (
    <AuthCard title="Daftar" description="Buat akun untuk mulai mengelola keuangan Anda.">
      <RegisterForm />
    </AuthCard>
  );
}
