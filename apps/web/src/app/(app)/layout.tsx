import { AppHeader } from '@/features/app-shell/app-header';
import { getCurrentUser } from '@/lib/server/current-user';
import type { ReactNode } from 'react';

/** Area setelah login (DEC-052): session diperiksa di server lewat API. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  return (
    <div className="flex min-h-dvh flex-col bg-surface-muted">
      <AppHeader displayName={user.displayName} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
    </div>
  );
}
