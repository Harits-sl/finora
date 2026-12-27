import {
  CATEGORY_ICONS,
  CATEGORY_NAME_MAX_LENGTH,
  type CategoryIcon,
  type CreateCategoryRequest as CreateCategoryRequestContract,
  NAME_PATTERN,
  TRANSACTION_TYPES,
  type TransactionType,
} from '@finora/contracts';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import { IsPlainName, trimString } from '../../../authentication/dto/normalize.js';

export class CreateCategoryRequest implements CreateCategoryRequestContract {
  @ApiProperty({
    minLength: 1,
    maxLength: CATEGORY_NAME_MAX_LENGTH,
    pattern: NAME_PATTERN,
    example: 'Kopi',
  })
  @Transform(trimString)
  @IsString()
  @Length(1, CATEGORY_NAME_MAX_LENGTH)
  @IsPlainName()
  name!: string;

  @ApiProperty({ enum: TRANSACTION_TYPES })
  @IsIn(TRANSACTION_TYPES)
  type!: TransactionType;

  @ApiPropertyOptional({ enum: CATEGORY_ICONS, nullable: true })
  @IsOptional()
  @IsIn(CATEGORY_ICONS)
  icon?: CategoryIcon | null;
}
