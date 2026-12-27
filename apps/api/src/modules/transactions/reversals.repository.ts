import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';

/** Sumber reversal: tepat satu transaksi atau satu transfer (DEC-043). */
export type ReversalSource = { transactionId: string } | { transferId: string };

@Injectable()
export class ReversalsRepository {
  /** Mengunci transfer agar dua reversal bersamaan berurutan. Transaksi: `TransactionsRepository`. */
  async lockTransfer(tx: Prisma.TransactionClient, userId: string, id: string): Promise<boolean> {
    const rows = await tx.$queryRaw<unknown[]>(Prisma.sql`
      SELECT 1 FROM transfers WHERE id = ${id}::uuid AND user_id = ${userId}::uuid FOR UPDATE
    `);
    return rows.length > 0;
  }

  create(
    tx: Prisma.TransactionClient,
    data: ReversalSource & { userId: string; reason: string; createdAt: Date },
  ) {
    return tx.reversal.create({ data, select: { id: true, reason: true, createdAt: true } });
  }
}
