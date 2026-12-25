import { AuthCard } from '@/features/auth/components';
import { LoginForm } from '@/features/auth/login-form';
import { loginNotice } from '@/features/auth/notices';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Masuk — FINORA' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { notice } = await searchParams;
  return (
    <AuthCard title="Masuk" description="Masuk ke akun FINORA Anda.">
      <LoginForm notice={loginNotice(notice)} />
    </AuthCard>
  );
}
