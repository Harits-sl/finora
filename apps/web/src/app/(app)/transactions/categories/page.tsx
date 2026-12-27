import { CategoriesView } from '@/features/categories/categories-view';
import { getCurrentUser } from '@/lib/server/current-user';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Kategori — FINORA' };

export default async function CategoriesPage() {
  await getCurrentUser();
  return <CategoriesView />;
}
