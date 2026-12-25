import type { ReactNode } from 'react';

/** Halaman Authentication berada di luar app shell, tanpa sidebar (wireframe). */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface-muted px-4 py-12">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <p className="text-center text-2xl font-bold tracking-tight text-brand">FINORA</p>
        {children}
      </div>
    </main>
  );
}
