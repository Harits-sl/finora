import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import { Prisma } from '../../../generated/prisma/client.js';
import type { Category, TransactionType } from '../../../generated/prisma/client.js';

export type CategoryRecord = Pick<
  Category,
  'id' | 'userId' | 'name' | 'type' | 'systemKey' | 'icon' | 'createdAt'
> & { hiddenBy: { userId: string }[] };

function categorySelect(userId: string) {
  return {
    id: true,
    userId: true,
    name: true,
    type: true,
    systemKey: true,
    icon: true,
    createdAt: true,
    hiddenBy: { where: { userId }, select: { userId: true } },
  } satisfies Prisma.CategorySelect;
}

/** System category atau milik pengguna, dan belum di-soft delete (DEC-014). */
function visibleTo(userId: string): Prisma.CategoryWhereInput {
  return { OR: [{ userId: null }, { userId }], deletedAt: null };
}

@Injectable()
export class CategoriesRepository {
  constructor(private readonly prisma: PrismaService) {}

  list(
    userId: string,
    filter: { type?: TransactionType; includeHidden: boolean },
  ): Promise<CategoryRecord[]> {
    return this.prisma.category.findMany({
      where: {
        ...visibleTo(userId),
        type: filter.type,
        ...(filter.includeHidden ? {} : { hiddenBy: { none: { userId } } }),
      },
      select: categorySelect(userId),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  find(userId: string, id: string): Promise<CategoryRecord | null> {
    return this.prisma.category.findFirst({
      where: { id, ...visibleTo(userId) },
      select: categorySelect(userId),
    });
  }

  /** System category atau milik pengguna, termasuk yang sudah di-soft delete atau tersembunyi. */
  async isKnown(userId: string, id: string): Promise<boolean> {
    const count = await this.prisma.category.count({
      where: { id, OR: [{ userId: null }, { userId }] },
    });
    return count > 0;
  }

  /**
   * Seperti `isKnown`, dengan lock `FOR SHARE` agar kategori tidak dapat di-soft delete sampai
   * transaction pemanggil selesai.
   */
  async lockForUse(
    tx: Prisma.TransactionClient,
    userId: string,
    id: string,
  ): Promise<{ type: TransactionType; isAvailable: boolean } | null> {
    const rows = await tx.$queryRaw<{ type: TransactionType; isAvailable: boolean }[]>(Prisma.sql`
      SELECT c.type::text AS type,
             c.deleted_at IS NULL AND NOT EXISTS (
               SELECT 1 FROM hidden_categories h
               WHERE h.category_id = c.id AND h.user_id = ${userId}::uuid
             ) AS "isAvailable"
      FROM categories c
      WHERE c.id = ${id}::uuid AND (c.user_id IS NULL OR c.user_id = ${userId}::uuid)
      FOR SHARE
    `);
    return rows[0] ?? null;
  }

  /**
   * Memakai `lower()` seperti unique index (P-11). Bukan `mode: 'insensitive'`, yang memakai
   * `ILIKE` sehingga `_` dan `%` di nama akan dibaca sebagai wildcard.
   */
  async isSystemName(type: TransactionType, name: string): Promise<boolean> {
    const rows = await this.prisma.$queryRaw<unknown[]>(Prisma.sql`
      SELECT 1 FROM categories
      WHERE user_id IS NULL AND type = ${type}::transaction_type AND lower(name) = lower(${name})
      LIMIT 1
    `);
    return rows.length > 0;
  }

  create(
    userId: string,
    data: { name: string; type: TransactionType; icon?: string | null },
  ): Promise<CategoryRecord> {
    return this.prisma.category.create({
      data: { ...data, userId },
      select: categorySelect(userId),
    });
  }

  /** `false` bila tidak ada, bukan milik pengguna, atau sudah dihapus. */
  async update(
    userId: string,
    id: string,
    data: { name?: string; icon?: string | null },
  ): Promise<boolean> {
    const result = await this.prisma.category.updateMany({
      where: { id, userId, deletedAt: null },
      data,
    });
    return result.count === 1;
  }

  async softDelete(userId: string, id: string): Promise<boolean> {
    const result = await this.prisma.category.updateMany({
      where: { id, userId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    return result.count === 1;
  }

  async hide(userId: string, categoryId: string): Promise<void> {
    await this.prisma.hiddenCategory.createMany({
      data: [{ userId, categoryId }],
      skipDuplicates: true,
    });
  }

  async unhide(userId: string, categoryId: string): Promise<void> {
    await this.prisma.hiddenCategory.deleteMany({ where: { userId, categoryId } });
  }
}
