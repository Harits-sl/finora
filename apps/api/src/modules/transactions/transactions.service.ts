import type {
  DataEnvelope,
  PaginatedEnvelope,
  TransactionResponse as TransactionResponseContract,
} from '@finora/contracts';
import { Injectable } from '@nestjs/common';
import { ApiException } from '../../common/errors/api.exception.js';
import { IdempotencyService } from '../../common/idempotency/idempotency.service.js';
import { pageMeta, pageOffset } from '../../common/pagination/pagination.js';
import { instantRange } from '../../common/time/period.js';
import { PrismaService } from '../../database/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AccountsPostingService } from '../accounts/accounts-posting.service.js';
import { AccountsService } from '../accounts/accounts.service.js';
import { CategoriesService } from './categories/categories.service.js';
import type { CreateTransactionRequest } from './dto/create-transaction.request.js';
import type { ListTransactionsQuery } from './dto/list-transactions.query.js';
import { TransactionResponse } from './dto/transaction.response.js';
import type { UpdateTransactionRequest } from './dto/update-transaction.request.js';
import { TransactionsRepository } from './transactions.repository.js';

type Envelope = DataEnvelope<TransactionResponseContract>;

/**
 * Business rules income dan expense (DEC-024, DEC-040, DEC-041, DEC-044). Saldo dan ledger hanya
 * diubah lewat Accounts posting service dalam database transaction yang sama (DEC-023).
 */
@Injectable()
export class TransactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly repository: TransactionsRepository,
    private readonly categories: CategoriesService,
    private readonly accounts: AccountsService,
    private readonly posting: AccountsPostingService,
    private readonly idempotency: IdempotencyService,
  ) {}

  async create(
    userId: string,
    idempotencyKey: string,
    body: CreateTransactionRequest,
  ): Promise<Envelope> {
    // Satu referensi waktu untuk validasi dan nilai default (DEC-044).
    const now = new Date();
    const outcome = await this.idempotency.execute<Envelope>(
      { userId, operation: 'CREATE_TRANSACTION', key: idempotencyKey, body },
      async (tx) => {
        const amount = new Prisma.Decimal(body.amount);
        if (!amount.greaterThan(0)) {
          throw invalid('amount', 'amount must be greater than zero');
        }
        const occurredAt = body.occurredAt ? new Date(body.occurredAt) : now;
        if (occurredAt > now) {
          throw invalid('occurredAt', 'occurredAt must not be in the future');
        }
        const { currencyCode } = await this.accounts.requireActiveForPosting(
          tx,
          userId,
          body.accountId,
        );
        await this.categories.requireAvailable(tx, userId, body.categoryId, body.type);

        const transaction = await this.repository.create(tx, {
          userId,
          accountId: body.accountId,
          categoryId: body.categoryId,
          type: body.type,
          amount,
          currencyCode,
          note: body.note ?? null,
          occurredAt,
        });
        await this.posting.post(tx, {
          userId,
          entries: [
            {
              accountId: body.accountId,
              entryType: body.type,
              sourceType: 'TRANSACTION',
              direction: body.type === 'INCOME' ? 'CREDIT' : 'DEBIT',
              amount,
              currencyCode,
              transactionId: transaction.id,
              effectiveAt: transaction.occurredAt,
            },
          ],
        });
        return {
          resourceId: transaction.id,
          responseBody: { data: TransactionResponse.from(transaction) },
        };
      },
    );
    return outcome.responseBody;
  }

  async list(
    userId: string,
    query: ListTransactionsQuery,
  ): Promise<PaginatedEnvelope<TransactionResponseContract>> {
    const { dateFrom, dateTo, accountId, categoryId } = query;
    if (dateFrom && dateTo && dateFrom > dateTo) {
      throw invalid('dateTo', 'dateTo must not be before dateFrom');
    }
    // Rekening atau kategori yang sudah dihapus tetap boleh dipakai memfilter riwayat (DEC-054).
    if (accountId) {
      await this.accounts.requireOwned(userId, accountId);
    }
    if (categoryId) {
      await this.categories.requireKnown(userId, categoryId);
    }
    const occurredAt =
      dateFrom || dateTo
        ? instantRange({ dateFrom, dateTo }, await this.repository.userTimezone(userId))
        : {};
    const { items, total } = await this.repository.list(
      userId,
      { type: query.type, accountId, categoryId, occurredAt, search: query.search },
      pageOffset(query),
    );
    return {
      data: items.map((item) => TransactionResponse.from(item)),
      meta: pageMeta(query, total),
    };
  }

  async get(userId: string, id: string): Promise<Envelope> {
    const transaction = await this.repository.find(this.prisma, userId, id);
    if (!transaction) {
      throw notFound();
    }
    return { data: TransactionResponse.from(transaction) };
  }

  /** Hanya metadata; ledger dan saldo tidak disentuh (DEC-024). */
  async update(userId: string, id: string, body: UpdateTransactionRequest): Promise<Envelope> {
    return this.prisma.$transaction(async (tx) => {
      if (!(await this.repository.lock(tx, userId, id))) {
        throw notFound();
      }
      const current = await this.repository.find(tx, userId, id);
      if (!current) {
        throw notFound();
      }
      if (current.reversals.length > 0) {
        throw new ApiException('ALREADY_REVERSED', 'A reversed transaction cannot be edited');
      }
      // Kategori yang tidak diganti tidak diperiksa ulang, walau sudah disembunyikan atau dihapus.
      const categoryId = body.categoryId === current.category.id ? undefined : body.categoryId;
      if (categoryId !== undefined) {
        await this.categories.requireAvailable(tx, userId, categoryId, current.type);
      }
      const note = body.note === current.note ? undefined : body.note;
      if (categoryId === undefined && note === undefined) {
        return { data: TransactionResponse.from(current) };
      }
      await this.repository.updateMetadata(tx, id, { categoryId, note });
      return this.getWithin(tx, userId, id);
    });
  }

  private async getWithin(
    tx: Prisma.TransactionClient,
    userId: string,
    id: string,
  ): Promise<Envelope> {
    const transaction = await this.repository.find(tx, userId, id);
    if (!transaction) {
      throw notFound();
    }
    return { data: TransactionResponse.from(transaction) };
  }
}

function invalid(field: string, message: string): ApiException {
  return new ApiException('VALIDATION_ERROR', 'Request validation failed', { [field]: [message] });
}

function notFound(): ApiException {
  return new ApiException('NOT_FOUND', 'Transaction not found');
}
