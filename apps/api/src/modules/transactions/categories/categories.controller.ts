import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { ApiProblemResponses } from '../../../common/errors/api-problem-responses.js';
import { CSRF_SECURITY, SESSION_SECURITY } from '../../../common/http/configure-app.js';
import { requireUuid } from '../../../common/http/require-uuid.js';
import { type AuthContext, CurrentAuth } from '../../authentication/session-auth.js';
import { CategoriesService } from './categories.service.js';
import { CategoryEnvelope, CategoryListEnvelope } from './dto/category.response.js';
import { CreateCategoryRequest } from './dto/create-category.request.js';
import { ListCategoriesQuery } from './dto/list-categories.query.js';
import { UpdateCategoryRequest } from './dto/update-category.request.js';

const NOT_FOUND_DETAIL = 'Category not found';

/** HTTP concerns saja; aturan bisnis berada di `CategoriesService` (IB-20). */
@ApiTags('Categories')
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @ApiSecurity(SESSION_SECURITY)
  @ApiProblemResponses('VALIDATION_ERROR', 'UNAUTHENTICATED', 'RATE_LIMITED')
  @ApiOkResponse({ type: CategoryListEnvelope })
  list(@CurrentAuth() auth: AuthContext, @Query() query: ListCategoriesQuery) {
    return this.categories.list(auth.userId, query);
  }

  @Post()
  @ApiSecurity({ [SESSION_SECURITY]: [], [CSRF_SECURITY]: [] })
  @ApiProblemResponses(
    'VALIDATION_ERROR',
    'UNAUTHENTICATED',
    'CSRF_INVALID',
    'CATEGORY_NAME_TAKEN',
    'RATE_LIMITED',
  )
  @HttpCode(HttpStatus.CREATED)
  @ApiCreatedResponse({ type: CategoryEnvelope })
  create(@CurrentAuth() auth: AuthContext, @Body() body: CreateCategoryRequest) {
    return this.categories.create(auth.userId, body);
  }

  @Patch(':id')
  @ApiSecurity({ [SESSION_SECURITY]: [], [CSRF_SECURITY]: [] })
  @ApiProblemResponses(
    'VALIDATION_ERROR',
    'UNAUTHENTICATED',
    'CSRF_INVALID',
    'NOT_FOUND',
    'CATEGORY_NAME_TAKEN',
    'RATE_LIMITED',
  )
  @ApiOkResponse({ type: CategoryEnvelope })
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body() body: UpdateCategoryRequest,
  ) {
    return this.categories.update(auth.userId, requireUuid(id, NOT_FOUND_DETAIL), body);
  }

  @Delete(':id')
  @ApiSecurity({ [SESSION_SECURITY]: [], [CSRF_SECURITY]: [] })
  @ApiProblemResponses('UNAUTHENTICATED', 'CSRF_INVALID', 'NOT_FOUND', 'RATE_LIMITED')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Soft delete kategori pengguna' })
  async softDelete(@CurrentAuth() auth: AuthContext, @Param('id') id: string): Promise<void> {
    await this.categories.softDelete(auth.userId, requireUuid(id, NOT_FOUND_DETAIL));
  }

  @Put(':id/hidden')
  @ApiSecurity({ [SESSION_SECURITY]: [], [CSRF_SECURITY]: [] })
  @ApiProblemResponses(
    'UNAUTHENTICATED',
    'CSRF_INVALID',
    'NOT_FOUND',
    'CATEGORY_NOT_HIDEABLE',
    'RATE_LIMITED',
  )
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'System category disembunyikan (idempoten)' })
  async hide(@CurrentAuth() auth: AuthContext, @Param('id') id: string): Promise<void> {
    await this.categories.hide(auth.userId, requireUuid(id, NOT_FOUND_DETAIL));
  }

  @Delete(':id/hidden')
  @ApiSecurity({ [SESSION_SECURITY]: [], [CSRF_SECURITY]: [] })
  @ApiProblemResponses('UNAUTHENTICATED', 'CSRF_INVALID', 'NOT_FOUND', 'RATE_LIMITED')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'System category ditampilkan kembali (idempoten)' })
  async unhide(@CurrentAuth() auth: AuthContext, @Param('id') id: string): Promise<void> {
    await this.categories.unhide(auth.userId, requireUuid(id, NOT_FOUND_DETAIL));
  }
}
