import {
  LEDGER_ENTRY_TYPES,
  LEDGER_SOURCE_TYPES,
  type LedgerEntryResponse as LedgerEntryResponseContract,
  type LedgerEntryType,
  type LedgerSourceType,
  type PaginatedEnvelope,
} from '@finora/contracts';
import { ApiProperty } from '@nestjs/swagger';
import { formatMoney } from '../../../common/money/money.js';
import { PageMetaResponse } from '../../../common/pagination/pagination.js';
import type { LedgerEntryRecord } from '../accounts.repository.js';

/** Item riwayat pergerakan saldo (DEC-043); ID sumber yang tidak berlaku bernilai `null`. */
export class LedgerEntryResponse implements LedgerEntryResponseContract {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: LEDGER_ENTRY_TYPES })
  entryType!: LedgerEntryType;

  @ApiProperty({ enum: LEDGER_SOURCE_TYPES })
  sourceType!: LedgerSourceType;

  @ApiProperty({ enum: ['DEBIT', 'CREDIT'] })
  direction!: 'DEBIT' | 'CREDIT';

  @ApiProperty({ example: '150000.0000' })
  amount!: string;

  @ApiProperty({ example: 'IDR' })
  currencyCode!: string;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  transactionId!: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  transferId!: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  reversalId!: string | null;

  @ApiProperty({ format: 'date-time' })
  effectiveAt!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  static from(entry: LedgerEntryRecord): LedgerEntryResponse {
    return {
      id: entry.id,
      entryType: entry.entryType,
      sourceType: entry.sourceType,
      direction: entry.direction,
      amount: formatMoney(entry.amount),
      currencyCode: entry.currencyCode,
      transactionId: entry.transactionId,
      transferId: entry.transferId,
      reversalId: entry.reversalId,
      effectiveAt: entry.effectiveAt.toISOString(),
      createdAt: entry.createdAt.toISOString(),
    };
  }
}

export class LedgerEntryListEnvelope implements PaginatedEnvelope<LedgerEntryResponseContract> {
  @ApiProperty({ type: [LedgerEntryResponse] })
  data!: LedgerEntryResponse[];

  @ApiProperty({ type: PageMetaResponse })
  meta!: PageMetaResponse;
}
