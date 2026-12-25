import { SecuritySettings } from '@/features/account-security/security-settings';
import { getCurrentUser } from '@/lib/server/current-user';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Keamanan akun — FINORA' };

export default async function SecurityPage() {
  const user = await getCurrentUser();
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">Keamanan akun</h1>
      <SecuritySettings email={user.email} timeZone={user.timezone} />
    </div>
  );
}
