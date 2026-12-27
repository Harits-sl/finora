'use client';

import { Button } from '@/components/ui/button';
import { FormAlert } from '@/features/auth/components';
import { LoadError, LoadingText } from '@/features/finance/components';
import { TransactionTabs } from '@/features/transactions/shared';
import { generalMessage, useLoad, useUnauthenticatedRedirect } from '@/features/finance/use-api';
import { categoriesApi } from '@/lib/finance-api';
import type { CategoryResponse, TransactionType } from '@finora/contracts';
import { Plus, Tag } from 'lucide-react';
import { useState } from 'react';
import { CategoryFormDialog, DeleteCategoryDialog } from './category-dialogs';
import { ICONS, SYSTEM_ICONS } from './icons';

const SECTIONS: { type: TransactionType; title: string; add: string }[] = [
  { type: 'EXPENSE', title: 'Pengeluaran', add: 'Tambah kategori pengeluaran' },
  { type: 'INCOME', title: 'Pemasukan', add: 'Tambah kategori pemasukan' },
];

type Open =
  | { kind: 'create'; type: TransactionType }
  | { kind: 'edit' | 'delete'; category: CategoryResponse };

export function CategoriesView() {
  const redirected = useUnauthenticatedRedirect();
  const [state, reload] = useLoad(() => categoriesApi.list(), 'categories');
  const [open, setOpen] = useState<Open>();
  const [error, setError] = useState<string>();
  const [toggling, setToggling] = useState<string>();

  function saved() {
    setOpen(undefined);
    reload();
  }

  async function toggleHidden(category: CategoryResponse) {
    setToggling(category.id);
    setError(undefined);
    try {
      await (category.isHidden ? categoriesApi.unhide : categoriesApi.hide)(category.id);
      reload();
    } catch (caught) {
      if (!redirected(caught)) setError(generalMessage(caught));
    } finally {
      setToggling(undefined);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">Kategori</h1>
      <TransactionTabs />
      {error && <FormAlert variant="error">{error}</FormAlert>}
      {state.kind === 'loading' && <LoadingText>Memuat kategori…</LoadingText>}
      {state.kind === 'error' && <LoadError error={state.error} onRetry={reload} />}
      {state.kind === 'ready' &&
        SECTIONS.map((section) => (
          <section key={section.type} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">{section.title}</h2>
              <Button
                variant="outline"
                aria-label={section.add}
                onClick={() => setOpen({ kind: 'create', type: section.type })}
              >
                <Plus aria-hidden="true" />
                Tambah
              </Button>
            </div>
            <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-card">
              {state.data
                .filter((category) => category.type === section.type)
                .map((category) => {
                  const key = category.icon ?? SYSTEM_ICONS[category.systemKey ?? ''];
                  const Icon = key ? ICONS[key].icon : Tag;
                  // "Lainnya" tidak dapat disembunyikan (DEC-040).
                  const hideable = category.isSystem && !category.systemKey?.startsWith('OTHER_');
                  return (
                    <li key={category.id} className="flex flex-wrap items-center gap-3 p-4">
                      <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
                      <span className="mr-auto min-w-0 text-sm font-medium break-words">
                        {category.name}
                        {category.isSystem && (
                          <span className="ml-2 text-xs font-normal text-muted-foreground">
                            Bawaan
                          </span>
                        )}
                        {category.isHidden && (
                          <span className="ml-2 rounded-md bg-muted px-2 py-0.5 text-xs font-normal">
                            Tersembunyi
                          </span>
                        )}
                      </span>
                      {hideable && (
                        <Button
                          variant="outline"
                          disabled={toggling === category.id}
                          aria-label={`${category.isHidden ? 'Tampilkan' : 'Sembunyikan'} ${category.name}`}
                          onClick={() => void toggleHidden(category)}
                        >
                          {category.isHidden ? 'Tampilkan' : 'Sembunyikan'}
                        </Button>
                      )}
                      {!category.isSystem && (
                        <>
                          <Button
                            variant="outline"
                            aria-label={`Ubah ${category.name}`}
                            onClick={() => setOpen({ kind: 'edit', category })}
                          >
                            Ubah
                          </Button>
                          <Button
                            variant="outline"
                            aria-label={`Hapus ${category.name}`}
                            onClick={() => setOpen({ kind: 'delete', category })}
                          >
                            Hapus
                          </Button>
                        </>
                      )}
                    </li>
                  );
                })}
            </ul>
          </section>
        ))}

      {open?.kind === 'create' && (
        <CategoryFormDialog type={open.type} onClose={() => setOpen(undefined)} onSaved={saved} />
      )}
      {open?.kind === 'edit' && (
        <CategoryFormDialog
          type={open.category.type}
          category={open.category}
          onClose={() => setOpen(undefined)}
          onSaved={saved}
        />
      )}
      {open?.kind === 'delete' && (
        <DeleteCategoryDialog
          category={open.category}
          onClose={() => setOpen(undefined)}
          onDeleted={saved}
        />
      )}
    </div>
  );
}
