import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';

const ACCOUNT_REFERENCE = { select: { id: true, name: true, deletedAt: true } } as const;

const TRANSFER_SELECT = {
  id: true,
  amount: true,
  currencyCode: true,
  note: true,
  occurredAt: true,
  createdAt: true,
  fromAccount: ACCOUNT_REFERENCE,
  toAccount: ACCOUNT_REFERENCE,
  reversals: { select: { id: true, reason: true, createdAt: true } },
} satisfies Prisma.TransferSelect;

export type TransferRecord = Prisma.TransferGetPayload<{ select: typeof TRANSFER_SELECT }>;

export interface NewTransfer {
  userId: string;
  fromAccountId: string;
  toAccountId: string;
  amount: Prisma.Decimal;
  currencyCode: string;
  note: string | null;
  occurredAt: Date;
}

@Injectable()
export class TransfersRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(tx: Prisma.TransactionClient, data: NewTransfer): Promise<TransferRecord> {
    return tx.transfer.create({ data, select: TRANSFER_SELECT });
  }

  find(userId: string, id: string): Promise<TransferRecord | null> {
    return this.findWithin(this.prisma, userId, id);
  }

  findWithin(
    client: Prisma.TransactionClient,
    userId: string,
    id: string,
  ): Promise<TransferRecord | null> {
    return client.transfer.findFirst({ where: { id, userId }, select: TRANSFER_SELECT });
  }

  async list(
    userId: string,
    page: { skip: number; take: number },
  ): Promise<{ items: TransferRecord[]; total: number }> {
    const where = { userId };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.transfer.findMany({
        where,
        select: TRANSFER_SELECT,
        // DEC-029.
        orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
        ...page,
      }),
      this.prisma.transfer.count({ where }),
    ]);
    return { items, total };
  }
}
