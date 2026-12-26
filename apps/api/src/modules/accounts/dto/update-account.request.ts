import {
  ACCOUNT_NAME_MAX_LENGTH,
  ACCOUNT_TYPES,
  type AccountType,
  type UpdateAccountRequest as UpdateAccountRequestContract,
} from '@finora/contracts';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import { trimString } from '../../authentication/dto/normalize.js';

/**
 * `PATCH /accounts/{id}`: hanya atribut non-finansial (DEC-038). `balance` dan `currencyCode`
 * tidak didefinisikan sehingga ditolak oleh validasi global (`forbidNonWhitelisted`).
 */
export class UpdateAccountRequest implements UpdateAccountRequestContract {
  @ApiPropertyOptional({ minLength: 1, maxLength: ACCOUNT_NAME_MAX_LENGTH })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Length(1, ACCOUNT_NAME_MAX_LENGTH)
  name?: string;

  @ApiPropertyOptional({ enum: ACCOUNT_TYPES })
  @IsOptional()
  @IsIn(ACCOUNT_TYPES)
  type?: AccountType;
}
