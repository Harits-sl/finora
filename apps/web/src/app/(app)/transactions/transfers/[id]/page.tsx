import { TransferDetail } from '@/features/transactions/transfer-detail';
import { getCurrentUser } from '@/lib/server/current-user';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Detail transfer — FINORA' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  const { id } = await params;
  return <TransferDetail id={encodeURIComponent(id)} timeZone={user.timezone} />;
}
