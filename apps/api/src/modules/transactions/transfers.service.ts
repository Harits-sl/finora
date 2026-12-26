import type {
  DataEnvelope,
  PaginatedEnvelope,
  TransferResponse as TransferResponseContract,
} from '@finora/contracts';
import { Injectable } from '@nestjs/common';
import { ApiException } from '../../common/errors/api.exception.js';
import { IdempotencyService } from '../../common/idempotency/idempotency.service.js';
import { type PaginationQuery, pageMeta, pageOffset } from '../../common/pagination/pagination.js';
import { AccountsPostingService } from '../accounts/accounts-posting.service.js';
import { AccountsService } from '../accounts/accounts.service.js';
import type { CreateTransferRequest } from './dto/create-transfer.request.js';
import { invalidField, parseMovement } from './money-movement.js';
import { TransferResponse } from './dto/transfer.response.js';
import { TransfersRepository } from './transfers.repository.js';

type Envelope = DataEnvelope<TransferResponseContract>;

/**
 * Business rules transfer (DEC-010, DEC-041, DEC-044). Debit dan credit dikirim ke Accounts posting
 * service sebagai satu batch atomik dalam database transaction yang sama (DEC-023).
 */
@Injectable()
export class TransfersService {
  constructor(
    private readonly repository: TransfersRepository,
    private readonly accounts: AccountsService,
    private readonly posting: AccountsPostingService,
    private readonly idempotency: IdempotencyService,
  ) {}

  async create(
    userId: string,
    idempotencyKey: string,
    body: CreateTransferRequest,
  ): Promise<Envelope> {
    // Satu referensi waktu untuk validasi dan nilai default (DEC-044).
    const now = new Date();
    const outcome = await this.idempotency.execute<Envelope>(
      { userId, operation: 'CREATE_TRANSFER', key: idempotencyKey, body },
      async (tx) => {
        const { fromAccountId, toAccountId } = body;
        const { amount, occurredAt } = parseMovement(body, now);
        if (fromAccountId === toAccountId) {
          throw invalidField('toAccountId', 'toAccountId must differ from fromAccountId');
        }
        const from = await this.accounts.requireActiveForPosting(tx, userId, fromAccountId);
        const to = await this.accounts.requireActiveForPosting(tx, userId, toAccountId);
        // Diperiksa sebelum insert: composite foreign key akan menolaknya sebagai `500`.
        if (from.currencyCode !== to.currencyCode) {
          throw new ApiException('CURRENCY_MISMATCH', 'Accounts must share the same currency');
        }
        const { currencyCode } = from;

        const transfer = await this.repository.create(tx, {
          userId,
          fromAccountId,
          toAccountId,
          amount,
          currencyCode,
          note: body.note ?? null,
          occurredAt,
        });
        const shared = {
          sourceType: 'TRANSFER',
          amount,
          currencyCode,
          transferId: transfer.id,
          effectiveAt: transfer.occurredAt,
        } as const;
        await this.posting.post(tx, {
          userId,
          entries: [
            { ...shared, accountId: fromAccountId, entryType: 'TRANSFER_OUT', direction: 'DEBIT' },
            { ...shared, accountId: toAccountId, entryType: 'TRANSFER_IN', direction: 'CREDIT' },
          ],
        });
        return { resourceId: transfer.id, responseBody: { data: TransferResponse.from(transfer) } };
      },
    );
    return outcome.responseBody;
  }

  async list(
    userId: string,
    query: PaginationQuery,
  ): Promise<PaginatedEnvelope<TransferResponseContract>> {
    const { items, total } = await this.repository.list(userId, pageOffset(query));
    return {
      data: items.map((item) => TransferResponse.from(item)),
      meta: pageMeta(query, total),
    };
  }

  async get(userId: string, id: string): Promise<Envelope> {
    const transfer = await this.repository.find(userId, id);
    if (!transfer) {
      throw new ApiException('NOT_FOUND', 'Transfer not found');
    }
    return { data: TransferResponse.from(transfer) };
  }
}
