import { AuthCard } from '@/features/auth/components';
import { VerifyEmail } from '@/features/auth/verify-email';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Verifikasi email — FINORA' };

export default function VerifyEmailPage() {
  return (
    <AuthCard title="Verifikasi email">
      <VerifyEmail />
    </AuthCard>
  );
}
