import type {
  AccountBalanceResponse as AccountBalanceResponseContract,
  DataEnvelope,
} from '@finora/contracts';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsISO8601, IsOptional, Matches } from 'class-validator';

/** Instant ISO 8601 dengan offset atau `Z` (DEC-044); tanggal atau waktu tanpa zona ditolak. */
const INSTANT_WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

/** Query `GET /accounts/{id}/balance`. */
export class AccountBalanceQuery {
  @ApiPropertyOptional({
    example: '2026-12-31T23:59:59+07:00',
    description:
      'Saldo historis dari ledger dengan effectiveAt ≤ asOf; tanpa nilai ini, saldo saat ini',
  })
  @IsOptional()
  @Matches(INSTANT_WITH_OFFSET, { message: 'asOf must be an ISO 8601 instant with offset or Z' })
  @IsISO8601({ strict: true, strictSeparator: true })
  asOf?: string;
}

export class AccountBalanceResponse implements AccountBalanceResponseContract {
  @ApiProperty({ enum: ['CURRENT', 'HISTORICAL'] })
  type!: 'CURRENT' | 'HISTORICAL';

  @ApiProperty({ example: 'IDR' })
  currencyCode!: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  asOf!: string | null;

  @ApiProperty({
    example: '1250000.0000',
    description: 'Saldo historis boleh negatif akibat transaksi mundur (DEC-041)',
  })
  balance!: string;
}

export class AccountBalanceEnvelope implements DataEnvelope<AccountBalanceResponseContract> {
  @ApiProperty({ type: AccountBalanceResponse })
  data!: AccountBalanceResponse;
}
