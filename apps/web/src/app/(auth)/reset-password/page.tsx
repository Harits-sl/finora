import { AuthCard } from '@/features/auth/components';
import { ResetPasswordForm } from '@/features/auth/reset-password-form';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Atur ulang password — FINORA' };

export default function ResetPasswordPage() {
  return (
    <AuthCard title="Atur ulang password">
      <ResetPasswordForm />
    </AuthCard>
  );
}
