import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

// Halaman sementara sampai halaman auth (tahap 2.10) dan app shell (tahap 2.11) dibuat.
export default function HomePage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>
            <h1 className="text-2xl font-semibold">FINORA</h1>
          </CardTitle>
          <CardDescription>Personal finance management</CardDescription>
        </CardHeader>
        <CardContent>
          <Button className="w-full">Masuk</Button>
        </CardContent>
      </Card>
    </main>
  );
}
