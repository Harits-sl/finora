import { SEARCH_MAX_LENGTH, TRANSACTION_TYPES, type TransactionType } from '@finora/contracts';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { LowerCaseUuid } from '../../../common/validation/uuid.js';
import { PaginationQuery } from '../../../common/pagination/pagination.js';
import { IsLocalDate } from '../../../common/validation/date.js';
import { HasNoControlCharacters, trimString } from '../../authentication/dto/normalize.js';

export class ListTransactionsQuery extends PaginationQuery {
  @ApiPropertyOptional({ example: '2026-12-01', description: 'Tanggal lokal pengguna' })
  @IsOptional()
  @IsLocalDate()
  dateFrom?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'Tanggal lokal pengguna, inklusif' })
  @IsOptional()
  @IsLocalDate()
  dateTo?: string;

  @ApiPropertyOptional({ enum: TRANSACTION_TYPES })
  @IsOptional()
  @IsIn(TRANSACTION_TYPES)
  type?: TransactionType;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @LowerCaseUuid()
  @IsUUID()
  accountId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @LowerCaseUuid()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ maxLength: SEARCH_MAX_LENGTH, description: 'Bagian dari `note`' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(SEARCH_MAX_LENGTH)
  @HasNoControlCharacters()
  search?: string;
}
