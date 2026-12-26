import {
  ACCOUNT_NAME_MAX_LENGTH,
  ACCOUNT_TYPES,
  type AccountType,
  type CreateAccountRequest as CreateAccountRequestContract,
  DEFAULT_CURRENCY_CODE,
  SUPPORTED_CURRENCY_CODES,
  SINGLE_LINE_TEXT_PATTERN,
} from '@finora/contracts';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import { IsMoneyString } from '../../../common/money/money.js';
import { HasNoControlCharacters, trimString } from '../../authentication/dto/normalize.js';

/** `POST /accounts` (api-endpoints.md, DEC-026, DEC-038). */
export class CreateAccountRequest implements CreateAccountRequestContract {
  @ApiProperty({
    minLength: 1,
    maxLength: ACCOUNT_NAME_MAX_LENGTH,
    pattern: SINGLE_LINE_TEXT_PATTERN,
    example: 'Rekening Utama',
  })
  @Transform(trimString)
  @IsString()
  @Length(1, ACCOUNT_NAME_MAX_LENGTH)
  @HasNoControlCharacters()
  name!: string;

  @ApiProperty({ enum: ACCOUNT_TYPES })
  @IsIn(ACCOUNT_TYPES)
  type!: AccountType;

  @ApiPropertyOptional({
    enum: SUPPORTED_CURRENCY_CODES,
    default: DEFAULT_CURRENCY_CODE,
    description: 'MVP hanya menerima IDR',
  })
  @IsOptional()
  @IsIn(SUPPORTED_CURRENCY_CODES)
  currencyCode?: string;

  @ApiPropertyOptional({
    example: '1250000.0000',
    default: '0.0000',
    description: 'Saldo awal ≥ 0; > 0 dicatat sebagai ledger entry OPENING_BALANCE (DEC-026)',
  })
  @IsOptional()
  @IsMoneyString()
  openingBalance?: string;
}
