import type {
  AccountBalanceResponse as AccountBalanceResponseContract,
  DataEnvelope,
} from '@finora/contracts';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional } from 'class-validator';
import { IsInstant } from '../../../common/validation/date.js';

/** Query `GET /accounts/{id}/balance`. */
export class AccountBalanceQuery {
  @ApiPropertyOptional({
    example: '2026-12-31T23:59:59+07:00',
    description:
      'Saldo historis dari ledger dengan effectiveAt ≤ asOf; tanpa nilai ini, saldo saat ini',
  })
  @IsOptional()
  @IsInstant()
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
