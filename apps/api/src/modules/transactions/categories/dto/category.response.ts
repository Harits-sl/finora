import {
  CATEGORY_ICONS,
  type CategoryIcon,
  type CategoryResponse as CategoryResponseContract,
  type DataEnvelope,
  TRANSACTION_TYPES,
  type TransactionType,
} from '@finora/contracts';
import { ApiProperty } from '@nestjs/swagger';
import type { CategoryRecord } from '../categories.repository.js';

export class CategoryResponse implements CategoryResponseContract {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Makanan & Minuman' })
  name!: string;

  @ApiProperty({ enum: TRANSACTION_TYPES })
  type!: TransactionType;

  @ApiProperty()
  isSystem!: boolean;

  @ApiProperty({ description: 'Disembunyikan oleh pengguna ini' })
  isHidden!: boolean;

  @ApiProperty({ type: String, nullable: true, example: 'FOOD_AND_DRINK' })
  systemKey!: string | null;

  @ApiProperty({ type: String, enum: CATEGORY_ICONS, nullable: true })
  icon!: CategoryIcon | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  static from(category: CategoryRecord): CategoryResponse {
    return {
      id: category.id,
      name: category.name,
      type: category.type,
      isSystem: category.userId === null,
      isHidden: category.hiddenBy.length > 0,
      systemKey: category.systemKey,
      // Hanya diisi lewat DTO yang membatasi nilainya pada `CATEGORY_ICONS`.
      icon: category.icon as CategoryIcon | null,
      createdAt: category.createdAt.toISOString(),
    };
  }
}

export class CategoryEnvelope implements DataEnvelope<CategoryResponseContract> {
  @ApiProperty({ type: CategoryResponse })
  data!: CategoryResponse;
}

export class CategoryListEnvelope implements DataEnvelope<CategoryResponseContract[]> {
  @ApiProperty({ type: [CategoryResponse] })
  data!: CategoryResponse[];
}
