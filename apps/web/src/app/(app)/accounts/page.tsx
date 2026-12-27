import { AccountsView } from '@/features/accounts/accounts-view';
import { getCurrentUser } from '@/lib/server/current-user';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Rekening — FINORA' };

export default async function AccountsPage() {
  await getCurrentUser();
  return <AccountsView />;
}
