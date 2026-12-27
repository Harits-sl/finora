import type {
  AccountResponse as AccountResponseContract,
  AccountListResponse,
  AccountType,
  CurrencyTotal,
  DataEnvelope,
} from '@finora/contracts';
import { ACCOUNT_TYPES } from '@finora/contracts';
import { ApiProperty } from '@nestjs/swagger';
import { formatMoney } from '../../../common/money/money.js';
import { PageMetaResponse } from '../../../common/pagination/pagination.js';
import type { AccountRecord } from '../accounts.repository.js';

export class AccountResponse implements AccountResponseContract {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Rekening Utama' })
  name!: string;

  @ApiProperty({ enum: ACCOUNT_TYPES })
  type!: AccountType;

  @ApiProperty({ example: 'IDR' })
  currencyCode!: string;

  @ApiProperty({ example: '1250000.0000', description: 'Saldo saat ini, empat desimal (DEC-030)' })
  balance!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  static from(account: AccountRecord): AccountResponse {
    return {
      id: account.id,
      name: account.name,
      type: account.type,
      currencyCode: account.currencyCode,
      balance: formatMoney(account.balance),
      createdAt: account.createdAt.toISOString(),
    };
  }
}

export class AccountEnvelope implements DataEnvelope<AccountResponseContract> {
  @ApiProperty({ type: AccountResponse })
  data!: AccountResponse;
}

export class CurrencyTotalResponse implements CurrencyTotal {
  @ApiProperty({ example: 'IDR' })
  currencyCode!: string;

  @ApiProperty({ example: '2500000.0000' })
  balance!: string;
}

export class AccountListMetaResponse extends PageMetaResponse {
  @ApiProperty({
    type: [CurrencyTotalResponse],
    description: 'Total saldo seluruh rekening aktif per currency, bukan hanya halaman ini',
  })
  totals!: CurrencyTotalResponse[];
}

export class AccountListEnvelope implements AccountListResponse {
  @ApiProperty({ type: [AccountResponse] })
  data!: AccountResponse[];

  @ApiProperty({ type: AccountListMetaResponse })
  meta!: AccountListMetaResponse;
}
