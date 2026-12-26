import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { TransactionType } from '../../generated/prisma/client.js';

const TRANSACTION_SELECT = {
  id: true,
  type: true,
  amount: true,
  currencyCode: true,
  note: true,
  occurredAt: true,
  createdAt: true,
  updatedAt: true,
  account: { select: { id: true, name: true, deletedAt: true } },
  category: { select: { id: true, name: true, deletedAt: true } },
  reversals: { select: { id: true, reason: true, createdAt: true } },
} satisfies Prisma.TransactionSelect;

export type TransactionRecord = Prisma.TransactionGetPayload<{ select: typeof TRANSACTION_SELECT }>;

export interface NewTransaction {
  userId: string;
  accountId: string;
  categoryId: string;
  type: TransactionType;
  amount: Prisma.Decimal;
  currencyCode: string;
  note: string | null;
  occurredAt: Date;
}

export interface TransactionFilter {
  type?: TransactionType;
  accountId?: string;
  categoryId?: string;
  occurredAt: { gte?: Date; lt?: Date };
  search?: string;
}

/** Prisma meneruskan `contains` ke `ILIKE` tanpa escape, sehingga `%` dan `_` menjadi wildcard. */
const escapeLike = (value: string) => value.replace(/[\\%_]/g, '\\$&');

@Injectable()
export class TransactionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tx: Prisma.TransactionClient, data: NewTransaction): Promise<TransactionRecord> {
    return tx.transaction.create({ data, select: TRANSACTION_SELECT });
  }

  find(
    client: PrismaService | Prisma.TransactionClient,
    userId: string,
    id: string,
  ): Promise<TransactionRecord | null> {
    return client.transaction.findFirst({ where: { id, userId }, select: TRANSACTION_SELECT });
  }

  async list(
    userId: string,
    filter: TransactionFilter,
    page: { skip: number; take: number },
  ): Promise<{ items: TransactionRecord[]; total: number }> {
    const where: Prisma.TransactionWhereInput = {
      userId,
      type: filter.type,
      accountId: filter.accountId,
      categoryId: filter.categoryId,
      occurredAt: filter.occurredAt,
      note: filter.search
        ? { contains: escapeLike(filter.search), mode: 'insensitive' }
        : undefined,
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.transaction.findMany({
        where,
        select: TRANSACTION_SELECT,
        // DEC-029.
        orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
        ...page,
      }),
      this.prisma.transaction.count({ where }),
    ]);
    return { items, total };
  }

  async userTimezone(userId: string): Promise<string> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { timezone: true },
    });
    return user.timezone;
  }

  /**
   * `FOR UPDATE`, bukan `FOR NO KEY UPDATE`: penyisipan `reversals` mengambil `FOR KEY SHARE` lewat
   * foreign key, sehingga edit dan reversal bersamaan tidak dapat lolos keduanya (DEC-024).
   */
  async lock(tx: Prisma.TransactionClient, userId: string, id: string): Promise<boolean> {
    const rows = await tx.$queryRaw<unknown[]>(Prisma.sql`
      SELECT 1 FROM transactions WHERE id = ${id}::uuid AND user_id = ${userId}::uuid FOR UPDATE
    `);
    return rows.length > 0;
  }

  async updateMetadata(
    tx: Prisma.TransactionClient,
    id: string,
    data: { categoryId?: string; note?: string | null },
  ): Promise<void> {
    await tx.transaction.update({ where: { id }, data });
  }
}
