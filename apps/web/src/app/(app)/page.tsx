import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getCurrentUser } from '@/lib/server/current-user';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Beranda — FINORA' };

/** Beranda sementara sampai Dashboard dibuat (Phase 4). */
export default async function HomePage() {
  const user = await getCurrentUser();
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">Halo, {user.displayName}</h1>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Selamat datang di FINORA</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Ringkasan rekening dan transaksi Anda akan tampil di sini.
        </CardContent>
      </Card>
    </div>
  );
}
