import {
  type DataEnvelope,
  type PaginatedEnvelope,
  TRANSACTION_TYPES,
  type TransactionResponse as TransactionResponseContract,
  type TransactionType,
} from '@finora/contracts';
import { ApiProperty } from '@nestjs/swagger';
import { formatMoney } from '../../../common/money/money.js';
import { PageMetaResponse } from '../../../common/pagination/pagination.js';
import type { TransactionRecord } from '../transactions.repository.js';
import { ResourceReferenceResponse, ReversalSummaryResponse } from './references.response.js';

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
    return {
      id: record.id,
      account: ResourceReferenceResponse.from(record.account),
      category: ResourceReferenceResponse.from(record.category),
      type: record.type,
      amount: formatMoney(record.amount),
      currencyCode: record.currencyCode,
      note: record.note,
      occurredAt: record.occurredAt.toISOString(),
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
      reversal: ReversalSummaryResponse.from(record.reversals[0]),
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
