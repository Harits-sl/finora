import { AppShell } from '@/features/app-shell/app-shell';
import { SIDEBAR_COOKIE } from '@/features/app-shell/sidebar-cookie';
import { getCurrentUser } from '@/lib/server/current-user';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';

/** Area setelah login (DEC-052): session diperiksa di server lewat API. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === '1';
  return (
    <AppShell displayName={user.displayName} initialCollapsed={collapsed}>
      {children}
    </AppShell>
  );
}
