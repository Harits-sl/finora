import { TransactionsView } from '@/features/transactions/transactions-view';
import { getCurrentUser } from '@/lib/server/current-user';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Transaksi — FINORA' };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ new?: string; accountId?: string }>;
}) {
  const user = await getCurrentUser();
  const params = await searchParams;
  return (
    <TransactionsView
      timeZone={user.timezone}
      openForm={params.new === '1'}
      initialAccountId={params.accountId}
    />
  );
}
