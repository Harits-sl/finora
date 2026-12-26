import {
  ACCOUNT_NAME_MAX_LENGTH,
  ACCOUNT_TYPES,
  type AccountType,
  type UpdateAccountRequest as UpdateAccountRequestContract,
  SINGLE_LINE_TEXT_PATTERN,
} from '@finora/contracts';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsString, Length, ValidateIf } from 'class-validator';
import { HasNoControlCharacters, trimString } from '../../authentication/dto/normalize.js';

/** `null` bukan "tidak dikirim": `@IsOptional()` akan meloloskannya ke kolom wajib. */
const isPresent = (_: object, value: unknown) => value !== undefined;

/**
 * `PATCH /accounts/{id}`: hanya atribut non-finansial (DEC-038). `balance` dan `currencyCode`
 * tidak didefinisikan sehingga ditolak oleh validasi global (`forbidNonWhitelisted`).
 */
export class UpdateAccountRequest implements UpdateAccountRequestContract {
  @ApiPropertyOptional({
    minLength: 1,
    maxLength: ACCOUNT_NAME_MAX_LENGTH,
    pattern: SINGLE_LINE_TEXT_PATTERN,
  })
  @ValidateIf(isPresent)
  @Transform(trimString)
  @IsString()
  @Length(1, ACCOUNT_NAME_MAX_LENGTH)
  @HasNoControlCharacters()
  name?: string;

  @ApiPropertyOptional({ enum: ACCOUNT_TYPES })
  @ValidateIf(isPresent)
  @IsIn(ACCOUNT_TYPES)
  type?: AccountType;
}
