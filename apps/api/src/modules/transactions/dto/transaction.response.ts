import {
  type DataEnvelope,
  type PaginatedEnvelope,
  type ResourceReference,
  type ReversalSummary,
  TRANSACTION_TYPES,
  type TransactionResponse as TransactionResponseContract,
  type TransactionType,
} from '@finora/contracts';
import { ApiProperty } from '@nestjs/swagger';
import { formatMoney } from '../../../common/money/money.js';
import { PageMetaResponse } from '../../../common/pagination/pagination.js';
import type { TransactionRecord } from '../transactions.repository.js';

class ResourceReferenceResponse implements ResourceReference {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  isDeleted!: boolean;
}

class ReversalSummaryResponse implements ReversalSummary {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  reason!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class TransactionResponse implements TransactionResponseContract {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ type: ResourceReferenceResponse })
  account!: ResourceReferenceResponse;

  @ApiProperty({ type: ResourceReferenceResponse })
  category!: ResourceReferenceResponse;

  @ApiProperty({ enum: TRANSACTION_TYPES })
  type!: TransactionType;

  @ApiProperty({ example: '50000.0000' })
  amount!: string;

  @ApiProperty({ example: 'IDR' })
  currencyCode!: string;

  @ApiProperty({ type: String, nullable: true })
  note!: string | null;

  @ApiProperty({ format: 'date-time' })
  occurredAt!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: string;

  @ApiProperty({ type: ReversalSummaryResponse, nullable: true })
  reversal!: ReversalSummaryResponse | null;

  static from(record: TransactionRecord): TransactionResponse {
    const reversal = record.reversals[0];
    const reference = (item: { id: string; name: string; deletedAt: Date | null }) => ({
      id: item.id,
      name: item.name,
      isDeleted: item.deletedAt !== null,
    });
    return {
      id: record.id,
      account: reference(record.account),
      category: reference(record.category),
      type: record.type,
      amount: formatMoney(record.amount),
      currencyCode: record.currencyCode,
      note: record.note,
      occurredAt: record.occurredAt.toISOString(),
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
      reversal: reversal
        ? {
            id: reversal.id,
            reason: reversal.reason,
            createdAt: reversal.createdAt.toISOString(),
          }
        : null,
    };
  }
}

export class TransactionEnvelope implements DataEnvelope<TransactionResponseContract> {
  @ApiProperty({ type: TransactionResponse })
  data!: TransactionResponse;
}

export class TransactionListEnvelope implements PaginatedEnvelope<TransactionResponseContract> {
  @ApiProperty({ type: [TransactionResponse] })
  data!: TransactionResponse[];

  @ApiProperty({ type: PageMetaResponse })
  meta!: PageMetaResponse;
}
