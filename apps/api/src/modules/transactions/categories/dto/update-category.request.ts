import {
  CATEGORY_ICONS,
  CATEGORY_NAME_MAX_LENGTH,
  type CategoryIcon,
  NAME_PATTERN,
  type UpdateCategoryRequest as UpdateCategoryRequestContract,
} from '@finora/contracts';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, Length, ValidateIf } from 'class-validator';
import { IsPlainName, trimString } from '../../../authentication/dto/normalize.js';

/** `type` tidak didefinisikan sehingga ditolak oleh validasi global (`forbidNonWhitelisted`). */
export class UpdateCategoryRequest implements UpdateCategoryRequestContract {
  @ApiPropertyOptional({
    minLength: 1,
    maxLength: CATEGORY_NAME_MAX_LENGTH,
    pattern: NAME_PATTERN,
  })
  // Bukan `@IsOptional()`: itu akan meloloskan `null` ke kolom wajib.
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimString)
  @IsString()
  @Length(1, CATEGORY_NAME_MAX_LENGTH)
  @IsPlainName()
  name?: string;

  @ApiPropertyOptional({ enum: CATEGORY_ICONS, nullable: true })
  @IsOptional()
  @IsIn(CATEGORY_ICONS)
  icon?: CategoryIcon | null;
}
