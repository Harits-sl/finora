import { TransactionDetail } from '@/features/transactions/transaction-detail';
import { getCurrentUser } from '@/lib/server/current-user';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Detail transaksi — FINORA' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  const { id } = await params;
  return <TransactionDetail id={encodeURIComponent(id)} timeZone={user.timezone} />;
}
