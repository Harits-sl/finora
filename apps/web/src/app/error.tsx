'use client';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/features/auth/components';

/**
 * Error tak terduga saat render, misalnya API tidak dapat dihubungi dari layout area login.
 * Ditempatkan di root karena error.tsx tidak menangkap error dari layout di segmen yang sama.
 */
export default function AppError({ retry }: { retry: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-4">
      <FormAlert variant="error">
        Halaman tidak dapat dimuat. Periksa koneksi Anda lalu coba lagi.
      </FormAlert>
      <Button size="lg" onClick={() => retry()}>
        Coba lagi
      </Button>
    </main>
  );
}
