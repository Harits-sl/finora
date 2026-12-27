import type { DataEnvelope, ReversalSummary } from '@finora/contracts';
import { Injectable } from '@nestjs/common';
import { ApiException } from '../../common/errors/api.exception.js';
import { PrismaService } from '../../database/prisma.service.js';
import { AccountsPostingService } from '../accounts/accounts-posting.service.js';
import { ReversalsRepository } from './reversals.repository.js';
import { TransactionsRepository } from './transactions.repository.js';
import { TransfersRepository } from './transfers.repository.js';

type Envelope = DataEnvelope<ReversalSummary>;

/**
 * Pembatalan transaksi dan transfer (DEC-012, DEC-043). Baris sumber dikunci lebih dulu, lalu
 * `reversals`, entry `REVERSAL`, dan saldo ditulis dalam satu database transaction. Waktu reversal
 * ditentukan server dan menjadi waktu efektif entry (DEC-041, DEC-044). Saldo negatif dan rekening
 * yang sudah dihapus ditolak oleh Accounts posting service.
 */
@Injectable()
export class ReversalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reversals: ReversalsRepository,
    private readonly transactions: TransactionsRepository,
    private readonly transfers: TransfersRepository,
    private readonly posting: AccountsPostingService,
  ) {}

  reverseTransaction(userId: string, id: string, reason: string): Promise<Envelope> {
    const now = new Date();
    return this.prisma.$transaction(async (tx) => {
      const source = (await this.transactions.lock(tx, userId, id))
        ? await this.transactions.find(tx, userId, id)
        : null;
      if (!source) {
        throw new ApiException('NOT_FOUND', 'Transaction not found');
      }
      if (source.reversals.length > 0) {
        throw new ApiException('ALREADY_REVERSED', 'Transaction is already reversed');
      }
      const reversal = await this.reversals.create(tx, {
        userId,
        transactionId: id,
        reason,
        createdAt: now,
      });
      await this.posting.post(tx, {
        userId,
        entries: [
          {
            accountId: source.account.id,
            entryType: 'REVERSAL',
            sourceType: 'REVERSAL',
            direction: source.type === 'INCOME' ? 'DEBIT' : 'CREDIT',
            amount: source.amount,
            currencyCode: source.currencyCode,
            reversalId: reversal.id,
            effectiveAt: reversal.createdAt,
          },
        ],
      });
      return toEnvelope(reversal);
    });
  }

  reverseTransfer(userId: string, id: string, reason: string): Promise<Envelope> {
    const now = new Date();
    return this.prisma.$transaction(async (tx) => {
      const source = (await this.reversals.lockTransfer(tx, userId, id))
        ? await this.transfers.findWithin(tx, userId, id)
        : null;
      if (!source) {
        throw new ApiException('NOT_FOUND', 'Transfer not found');
      }
      if (source.reversals.length > 0) {
        throw new ApiException('ALREADY_REVERSED', 'Transfer is already reversed');
      }
      const reversal = await this.reversals.create(tx, {
        userId,
        transferId: id,
        reason,
        createdAt: now,
      });
      const shared = {
        entryType: 'REVERSAL',
        sourceType: 'REVERSAL',
        amount: source.amount,
        currencyCode: source.currencyCode,
        reversalId: reversal.id,
        effectiveAt: reversal.createdAt,
      } as const;
      await this.posting.post(tx, {
        userId,
        entries: [
          { ...shared, accountId: source.fromAccount.id, direction: 'CREDIT' },
          { ...shared, accountId: source.toAccount.id, direction: 'DEBIT' },
        ],
      });
      return toEnvelope(reversal);
    });
  }
}

function toEnvelope(reversal: { id: string; reason: string; createdAt: Date }): Envelope {
  return {
    data: { id: reversal.id, reason: reversal.reason, createdAt: reversal.createdAt.toISOString() },
  };
}
