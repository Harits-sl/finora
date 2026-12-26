import type {
  DataEnvelope,
  PaginatedEnvelope,
  TransferResponse as TransferResponseContract,
} from '@finora/contracts';
import { ApiProperty } from '@nestjs/swagger';
import { formatMoney } from '../../../common/money/money.js';
import { PageMetaResponse } from '../../../common/pagination/pagination.js';
import type { TransferRecord } from '../transfers.repository.js';
import { ResourceReferenceResponse, ReversalSummaryResponse } from './references.response.js';

export class TransferResponse implements TransferResponseContract {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ type: ResourceReferenceResponse })
  fromAccount!: ResourceReferenceResponse;

  @ApiProperty({ type: ResourceReferenceResponse })
  toAccount!: ResourceReferenceResponse;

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

  @ApiProperty({ type: ReversalSummaryResponse, nullable: true })
  reversal!: ReversalSummaryResponse | null;

  static from(record: TransferRecord): TransferResponse {
    return {
      id: record.id,
      fromAccount: ResourceReferenceResponse.from(record.fromAccount),
      toAccount: ResourceReferenceResponse.from(record.toAccount),
      amount: formatMoney(record.amount),
      currencyCode: record.currencyCode,
      note: record.note,
      occurredAt: record.occurredAt.toISOString(),
      createdAt: record.createdAt.toISOString(),
      reversal: ReversalSummaryResponse.from(record.reversals[0]),
    };
  }
}

export class TransferEnvelope implements DataEnvelope<TransferResponseContract> {
  @ApiProperty({ type: TransferResponse })
  data!: TransferResponse;
}

export class TransferListEnvelope implements PaginatedEnvelope<TransferResponseContract> {
  @ApiProperty({ type: [TransferResponse] })
  data!: TransferResponse[];

  @ApiProperty({ type: PageMetaResponse })
  meta!: PageMetaResponse;
}
