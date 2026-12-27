import { AccountDetail } from '@/features/accounts/account-detail';
import { getCurrentUser } from '@/lib/server/current-user';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Detail rekening — FINORA' };

export default async function AccountPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  const { id } = await params;
  // ID berasal dari URL; di-encode agar tidak mengubah path request API.
  return <AccountDetail id={encodeURIComponent(id)} timeZone={user.timezone} />;
}
