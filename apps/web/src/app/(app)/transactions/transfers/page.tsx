import { TransfersView } from '@/features/transactions/transfers-view';
import { getCurrentUser } from '@/lib/server/current-user';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Transfer — FINORA' };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ new?: string; from?: string }>;
}) {
  const user = await getCurrentUser();
  const params = await searchParams;
  return (
    <TransfersView
      timeZone={user.timezone}
      openForm={params.new === '1'}
      initialFromId={params.from}
    />
  );
}
