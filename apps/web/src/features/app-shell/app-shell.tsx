'use client';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { MESSAGES } from '@/features/auth/messages';
import { authApi } from '@/lib/auth-api';
import { cn } from '@/lib/utils';
import {
  House,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Tags,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { SIDEBAR_COOKIE } from './sidebar-cookie';

/** Menu area login; Transaksi (3.9) dan Dashboard (Phase 4) ditambahkan saat halamannya ada. */
export const NAV_ITEMS = [
  { href: '/', label: 'Beranda', icon: House },
  { href: '/accounts', label: 'Rekening', icon: Wallet },
  { href: '/transactions/categories', label: 'Kategori', icon: Tags },
  { href: '/settings/security', label: 'Keamanan akun', icon: ShieldCheck },
] as const;

function Brand() {
  return (
    <Link href="/" className="text-xl font-bold tracking-tight text-brand">
      FINORA
    </Link>
  );
}

function Navigation({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Navigasi utama">
      <ul className="flex flex-col gap-1">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = href === '/' ? pathname === '/' : pathname.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                onClick={onNavigate}
                aria-current={active ? 'page' : undefined}
                title={collapsed ? label : undefined}
                className={cn(
                  'flex h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                  active && 'bg-accent text-foreground',
                  collapsed && 'justify-center px-0',
                )}
              >
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                <span className={cn(collapsed && 'sr-only')}>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Account({ displayName, collapsed }: { displayName: string; collapsed: boolean }) {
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
    <div className="mt-auto flex flex-col gap-2 border-t border-border pt-3">
      <span
        className={cn('truncate px-3 text-sm text-muted-foreground', collapsed && 'sr-only')}
        title={displayName}
      >
        {displayName}
      </span>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button
        variant="outline"
        disabled={pending}
        onClick={() => void logout()}
        title={collapsed ? 'Keluar' : undefined}
      >
        <LogOut aria-hidden="true" />
        <span className={cn(collapsed && 'sr-only')}>Keluar</span>
      </Button>
    </div>
  );
}

/**
 * Sidebar yang dapat diciutkan pada lebar ≥ 1024px dan drawer di bawahnya (DEC-020, amandemen
 * DEC-052). Keadaan ciut disimpan di cookie agar render server sama dengan klien.
 */
export function AppShell({
  displayName,
  initialCollapsed = false,
  children,
}: {
  displayName: string;
  initialCollapsed?: boolean;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [drawerOpen, setDrawerOpen] = useState(false);

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? '1' : '0'}; Path=/; Max-Age=31536000; SameSite=Lax`;
  }

  return (
    <div className="flex min-h-dvh flex-col bg-surface-muted lg:flex-row">
      <header className="flex items-center gap-3 border-b border-border bg-card px-4 py-3 lg:hidden">
        <Button
          variant="outline"
          size="icon"
          aria-label="Buka menu"
          onClick={() => setDrawerOpen(true)}
        >
          <Menu aria-hidden="true" />
        </Button>
        <Brand />
      </header>
      {drawerOpen && (
        <Dialog title="Menu" side="left" onClose={() => setDrawerOpen(false)}>
          <Navigation collapsed={false} onNavigate={() => setDrawerOpen(false)} />
          <Account displayName={displayName} collapsed={false} />
        </Dialog>
      )}
      <aside
        className={cn(
          'sticky top-0 hidden h-dvh shrink-0 flex-col gap-4 overflow-y-auto border-r border-border bg-card p-3 lg:flex',
          collapsed ? 'w-16' : 'w-60',
        )}
      >
        <div className={cn('flex items-center justify-between', collapsed && 'justify-center')}>
          {!collapsed && (
            <span className="px-3">
              <Brand />
            </span>
          )}
          <Button
            variant="ghost"
            size="icon"
            aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            aria-expanded={!collapsed}
            onClick={toggle}
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" />
            ) : (
              <PanelLeftClose aria-hidden="true" />
            )}
          </Button>
        </div>
        <Navigation collapsed={collapsed} />
        <Account displayName={displayName} collapsed={collapsed} />
      </aside>
      <main className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-4 py-8">{children}</main>
    </div>
  );
}
