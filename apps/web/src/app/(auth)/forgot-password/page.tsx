import { AuthCard } from '@/features/auth/components';
import { ForgotPasswordForm } from '@/features/auth/forgot-password-form';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Lupa password — FINORA' };

export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="Lupa password"
      description="Masukkan email akun Anda. Kami akan mengirim tautan untuk mengatur ulang password."
    >
      <ForgotPasswordForm />
    </AuthCard>
  );
}
