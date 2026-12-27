import type {
  AccountBalanceResponse,
  AccountListResponse,
  AccountResponse as AccountResponseContract,
  DataEnvelope,
  LedgerEntryResponse as LedgerEntryResponseContract,
  PaginatedEnvelope,
} from '@finora/contracts';
import { DEFAULT_CURRENCY_CODE } from '@finora/contracts';
import { Injectable } from '@nestjs/common';
import { ApiException } from '../../common/errors/api.exception.js';
import { IdempotencyService } from '../../common/idempotency/idempotency.service.js';
import { formatMoney } from '../../common/money/money.js';
import { type PaginationQuery, pageMeta, pageOffset } from '../../common/pagination/pagination.js';
import { PrismaService } from '../../database/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import { AccountsPostingService } from './accounts-posting.service.js';
import { type AccountRecord, AccountsRepository } from './accounts.repository.js';
import type { CreateAccountRequest } from './dto/create-account.request.js';
import type { UpdateAccountRequest } from './dto/update-account.request.js';
import { AccountResponse } from './dto/account.response.js';
import { LedgerEntryResponse } from './dto/ledger-entry.response.js';

const ZERO = new Prisma.Decimal(0);

/**
 * Business rules Accounts (DEC-023, DEC-026, DEC-032, DEC-038). Rekening yang sudah di-soft delete
 * diperlakukan sebagai tidak ada oleh seluruh endpoint (`404`), sama seperti rekening milik orang lain.
 */
@Injectable()
export class AccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly repository: AccountsRepository,
    private readonly posting: AccountsPostingService,
    private readonly idempotency: IdempotencyService,
  ) {}

  async list(userId: string, query: PaginationQuery): Promise<AccountListResponse> {
    const [{ items, total }, totals] = await Promise.all([
      this.repository.listActive(userId, pageOffset(query)),
      this.repository.totalsByCurrency(userId),
    ]);
    return {
      data: items.map((item) => AccountResponse.from(item)),
      meta: {
        ...pageMeta(query, total),
        totals: totals.map(({ currencyCode, balance }) => ({
          currencyCode,
          balance: formatMoney(balance),
        })),
      },
    };
  }

  async get(userId: string, id: string): Promise<DataEnvelope<AccountResponseContract>> {
    return { data: AccountResponse.from(await this.requireActive(userId, id)) };
  }

  /**
   * Rekening, opening balance, dan inisialisasi `balance` dalam satu database transaction yang
   * dikendalikan Accounts sendiri (DEC-023, DEC-026); retry dengan key yang sama me-replay hasilnya.
   */
  async create(
    userId: string,
    idempotencyKey: string,
    body: CreateAccountRequest,
  ): Promise<DataEnvelope<AccountResponseContract>> {
    const outcome = await this.idempotency.execute<DataEnvelope<AccountResponseContract>>(
      { userId, operation: 'CREATE_ACCOUNT', key: idempotencyKey, body },
      async (tx) => {
        const currencyCode = body.currencyCode ?? DEFAULT_CURRENCY_CODE;
        const account = await this.repository.create(tx, {
          userId,
          name: body.name,
          type: body.type,
          currencyCode,
        });
        const opening = new Prisma.Decimal(body.openingBalance ?? '0');
        let balance = ZERO;
        // Saldo awal Rp0 tidak membuat ledger entry (DEC-026).
        if (opening.greaterThan(0)) {
          const result = await this.posting.post(tx, {
            userId,
            entries: [
              {
                accountId: account.id,
                entryType: 'OPENING_BALANCE',
                sourceType: 'ACCOUNT_OPENING',
                direction: 'CREDIT',
                amount: opening,
                currencyCode,
                effectiveAt: account.createdAt,
              },
            ],
          });
          balance = result.balances.get(account.id) ?? ZERO;
        }
        return {
          resourceId: account.id,
          responseBody: { data: AccountResponse.from({ ...account, balance }) },
        };
      },
    );
    return outcome.responseBody;
  }

  async update(
    userId: string,
    id: string,
    body: UpdateAccountRequest,
  ): Promise<DataEnvelope<AccountResponseContract>> {
    const data = { name: body.name, type: body.type };
    const hasChanges = data.name !== undefined || data.type !== undefined;
    if (hasChanges && !(await this.repository.updateAttributes(this.prisma, userId, id, data))) {
      throw notFound();
    }
    return this.get(userId, id);
  }

  /**
   * Soft delete hanya bila `balance` = 0 (DEC-032). Baris dikunci lebih dulu dengan mode yang sama
   * dengan posting service, sehingga soft delete dan posting bersamaan tidak dapat lolos keduanya.
   */
  async softDelete(userId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const locked = await this.repository.lockActive(tx, userId, id);
      if (!locked) {
        throw notFound();
      }
      if (!locked.balance.isZero()) {
        throw new ApiException(
          'ACCOUNT_BALANCE_NOT_ZERO',
          'Account balance must be zero before the account can be deleted; empty it with a transfer or an expense first',
        );
      }
      await this.repository.markDeleted(tx, id);
    });
  }

  async listLedgerEntries(
    userId: string,
    id: string,
    query: PaginationQuery,
  ): Promise<PaginatedEnvelope<LedgerEntryResponseContract>> {
    await this.requireActive(userId, id);
    const { items, total } = await this.repository.listLedgerEntries(id, pageOffset(query));
    return {
      data: items.map((item) => LedgerEntryResponse.from(item)),
      meta: pageMeta(query, total),
    };
  }

  /** Tanpa `asOf`: `accounts.balance`. Dengan `asOf`: dari ledger `effective_at` ≤ `asOf` (IB-28). */
  async balance(
    userId: string,
    id: string,
    asOf: string | undefined,
  ): Promise<DataEnvelope<AccountBalanceResponse>> {
    const account = await this.requireActive(userId, id);
    if (asOf === undefined) {
      return {
        data: {
          type: 'CURRENT',
          currencyCode: account.currencyCode,
          asOf: null,
          balance: formatMoney(account.balance),
        },
      };
    }
    const instant = new Date(asOf);
    return {
      data: {
        type: 'HISTORICAL',
        currencyCode: account.currencyCode,
        asOf: instant.toISOString(),
        balance: formatMoney(await this.repository.historicalBalance(id, instant)),
      },
    };
  }

  /**
   * Untuk modul pemanggil posting service, sebelum menulis entitas sumber: rekening orang lain harus
   * `404`, bukan pelanggaran foreign key. Posting service tetap memeriksa ulang di bawah lock.
   */
  async requireActiveForPosting(
    tx: Prisma.TransactionClient,
    userId: string,
    id: string,
  ): Promise<{ currencyCode: string }> {
    const account = await this.repository.findOwned(tx, userId, id);
    if (!account) {
      throw notFound();
    }
    if (account.deletedAt !== null) {
      throw new ApiException('ACCOUNT_NOT_ACTIVE', 'Account is not active');
    }
    return { currencyCode: account.currencyCode };
  }

  /** Milik pengguna, termasuk yang sudah di-soft delete (riwayat tetap dapat difilter). */
  async requireOwned(userId: string, id: string): Promise<void> {
    if (!(await this.repository.findOwned(this.prisma, userId, id))) {
      throw notFound();
    }
  }

  private async requireActive(userId: string, id: string): Promise<AccountRecord> {
    const account = await this.repository.findActive(this.prisma, userId, id);
    if (!account) {
      throw notFound();
    }
    return account;
  }
}

function notFound(): ApiException {
  return new ApiException('NOT_FOUND', 'Account not found');
}
