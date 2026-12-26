import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, type PageMeta } from '@finora/contracts';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

/** Batas agar `skip` tetap integer yang aman. */
const MAX_PAGE = Math.floor(Number.MAX_SAFE_INTEGER / MAX_PAGE_SIZE);

/** Query pagination page-based (IB-26): `page` mulai dari 1, `pageSize` 1–100 (default 25). */
export class PaginationQuery {
  @ApiPropertyOptional({ minimum: 1, maximum: MAX_PAGE, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE)
  page: number = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: MAX_PAGE_SIZE, default: DEFAULT_PAGE_SIZE })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  pageSize: number = DEFAULT_PAGE_SIZE;
}

export function pageOffset(query: PaginationQuery): { skip: number; take: number } {
  return { skip: (query.page - 1) * query.pageSize, take: query.pageSize };
}

export function pageMeta(query: PaginationQuery, totalItems: number): PageMeta {
  return {
    page: query.page,
    pageSize: query.pageSize,
    totalItems,
    totalPages: Math.ceil(totalItems / query.pageSize),
  };
}

export class PageMetaResponse implements PageMeta {
  @ApiProperty({ example: 1 })
  page!: number;
  @ApiProperty({ example: 25 })
  pageSize!: number;
  @ApiProperty({ example: 0 })
  totalItems!: number;
  @ApiProperty({ example: 0 })
  totalPages!: number;
}
