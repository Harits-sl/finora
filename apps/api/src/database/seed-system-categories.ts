import type { PrismaClient } from '../generated/prisma/client.js';
import { SYSTEM_CATEGORIES } from './system-categories.js';

/**
 * Upsert system categories berdasarkan `system_key` (DEC-046 P-10).
 * Aman dijalankan berulang. Hanya `name` yang diperbarui; `type` adalah bagian identitas
 * kategori dan dirujuk FK `(category_id, type)` dari transaksi, sehingga tidak diubah seed.
 * Seed tidak menulis ledger maupun saldo (DEC-023).
 */
export async function seedSystemCategories(prisma: PrismaClient): Promise<void> {
  await prisma.$transaction(
    SYSTEM_CATEGORIES.map((category) =>
      prisma.category.upsert({
        where: { systemKey: category.systemKey },
        create: { systemKey: category.systemKey, type: category.type, name: category.name },
        update: { name: category.name },
      }),
    ),
  );
}
