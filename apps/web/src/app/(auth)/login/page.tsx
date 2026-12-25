import { AuthCard } from '@/features/auth/components';
import { LoginForm } from '@/features/auth/login-form';
import { RESET_NOTICE } from '@/features/auth/reset-password-form';
import { VERIFIED_NOTICE } from '@/features/auth/verify-email';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Masuk — FINORA' };

const NOTICES: Record<string, string> = {
  [VERIFIED_NOTICE]: 'Email berhasil diverifikasi. Silakan masuk.',
  [RESET_NOTICE]:
    'Password berhasil diganti dan semua perangkat telah dikeluarkan. Silakan masuk dengan password baru.',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { notice } = await searchParams;
  return (
    <AuthCard title="Masuk" description="Masuk ke akun FINORA Anda.">
      <LoginForm notice={typeof notice === 'string' ? NOTICES[notice] : undefined} />
    </AuthCard>
  );
}
