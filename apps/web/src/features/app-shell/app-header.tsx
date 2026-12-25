'use client';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { authApi } from '@/lib/auth-api';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { MESSAGES } from '@/features/auth/messages';

/** Menu app shell minimal (DEC-052 amandemen): sidebar collapsible dibuat di Phase 3. */
export const NAV_ITEMS = [
  { href: '/', label: 'Beranda' },
  { href: '/settings/security', label: 'Keamanan akun' },
] as const;

export function AppHeader({ displayName }: { displayName: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function logout() {
    setPending(true);
    setError(undefined);
    try {
      // Idempoten: session yang sudah tidak berlaku tetap dijawab 204 dan cookie dihapus.
      await authApi.logout();
      router.replace('/login');
      router.refresh();
    } catch {
      setPending(false);
      setError(MESSAGES.unavailable);
    }
  }

  return (
    <header className="border-b border-border bg-card">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <Link href="/" className="text-xl font-bold tracking-tight text-brand">
          FINORA
        </Link>
        <nav aria-label="Navigasi utama" className="order-last w-full sm:order-none sm:w-auto">
          <ul className="flex gap-1">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'inline-flex h-8 items-center rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                      active && 'bg-accent text-foreground',
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <span className="max-w-40 truncate text-sm text-muted-foreground" title={displayName}>
            {displayName}
          </span>
          <Button variant="outline" disabled={pending} onClick={() => void logout()}>
            Keluar
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="mx-auto max-w-6xl px-4 pb-3 text-sm text-destructive">
          {error}
        </p>
      )}
    </header>
  );
}
