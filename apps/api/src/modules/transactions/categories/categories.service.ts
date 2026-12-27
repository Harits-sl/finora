import type { CategoryResponse as CategoryResponseContract, DataEnvelope } from '@finora/contracts';
import { Injectable } from '@nestjs/common';
import { ApiException } from '../../../common/errors/api.exception.js';
import { Prisma } from '../../../generated/prisma/client.js';
import { CategoriesRepository, type CategoryRecord } from './categories.repository.js';
import { CategoryResponse } from './dto/category.response.js';
import type { CreateCategoryRequest } from './dto/create-category.request.js';
import type { ListCategoriesQuery } from './dto/list-categories.query.js';
import type { UpdateCategoryRequest } from './dto/update-category.request.js';

/** "Lainnya" tidak dapat disembunyikan (DEC-040). */
const NOT_HIDEABLE: readonly string[] = ['OTHER_INCOME', 'OTHER_EXPENSE'];

/**
 * Business rules Categories (DEC-014, DEC-040, DEC-046). Operasi yang tidak berlaku untuk jenis
 * kategorinya (mengubah system category, menyembunyikan kategori pengguna) dijawab `404`.
 */
@Injectable()
export class CategoriesService {
  constructor(private readonly repository: CategoriesRepository) {}

  async list(
    userId: string,
    query: ListCategoriesQuery,
  ): Promise<DataEnvelope<CategoryResponseContract[]>> {
    const items = await this.repository.list(userId, {
      type: query.type,
      includeHidden: query.includeHidden === 'true',
    });
    return { data: items.map((item) => CategoryResponse.from(item)) };
  }

  async create(
    userId: string,
    body: CreateCategoryRequest,
  ): Promise<DataEnvelope<CategoryResponseContract>> {
    await this.rejectSystemName(body.type, body.name);
    const category = await rejectDuplicateName(() => this.repository.create(userId, body));
    return { data: CategoryResponse.from(category) };
  }

  async update(
    userId: string,
    id: string,
    body: UpdateCategoryRequest,
  ): Promise<DataEnvelope<CategoryResponseContract>> {
    const category = await this.requireOwned(userId, id);
    const { name, icon } = body;
    if (name === undefined && icon === undefined) {
      return { data: CategoryResponse.from(category) };
    }
    if (name !== undefined) {
      await this.rejectSystemName(category.type, name);
    }
    const data = { name, icon };
    if (!(await rejectDuplicateName(() => this.repository.update(userId, id, data)))) {
      throw notFound();
    }
    return {
      data: CategoryResponse.from({
        ...category,
        name: name ?? category.name,
        icon: icon === undefined ? category.icon : icon,
      }),
    };
  }

  /** Soft delete: transaksi lama tetap mereferensikan kategori ini. */
  async softDelete(userId: string, id: string): Promise<void> {
    if (!(await this.repository.softDelete(userId, id))) {
      throw notFound();
    }
  }

  async hide(userId: string, id: string): Promise<void> {
    const category = await this.requireSystem(userId, id);
    if (category.systemKey !== null && NOT_HIDEABLE.includes(category.systemKey)) {
      throw new ApiException('CATEGORY_NOT_HIDEABLE', 'This category cannot be hidden');
    }
    await this.repository.hide(userId, id);
  }

  async unhide(userId: string, id: string): Promise<void> {
    await this.requireSystem(userId, id);
    await this.repository.unhide(userId, id);
  }

  /** Untuk transaksi baru atau penggantian kategori (DEC-040), di dalam transaction pemanggil. */
  async requireAvailable(
    tx: Prisma.TransactionClient,
    userId: string,
    id: string,
    type: CategoryRecord['type'],
  ): Promise<void> {
    const category = await this.repository.lockForUse(tx, userId, id);
    if (!category) {
      throw notFound();
    }
    if (!category.isAvailable) {
      throw new ApiException('CATEGORY_NOT_AVAILABLE', 'Category is not available');
    }
    if (category.type !== type) {
      throw new ApiException('CATEGORY_TYPE_MISMATCH', 'Category type does not match');
    }
  }

  /** Untuk filter riwayat: kategori terhapus atau tersembunyi tetap dikenali (DEC-054). */
  async requireKnown(userId: string, id: string): Promise<void> {
    if (!(await this.repository.isKnown(userId, id))) {
      throw notFound();
    }
  }

  private async requireOwned(userId: string, id: string): Promise<CategoryRecord> {
    const category = await this.repository.find(userId, id);
    if (category?.userId !== userId) {
      throw notFound();
    }
    return category;
  }

  private async requireSystem(userId: string, id: string): Promise<CategoryRecord> {
    const category = await this.repository.find(userId, id);
    if (!category || category.userId !== null) {
      throw notFound();
    }
    return category;
  }

  private async rejectSystemName(type: CategoryRecord['type'], name: string): Promise<void> {
    if (await this.repository.isSystemName(type, name)) {
      throw nameTaken();
    }
  }
}

/** Keunikan per pengguna ditegakkan unique index, sehingga aman terhadap request bersamaan. */
async function rejectDuplicateName<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw nameTaken();
    }
    throw error;
  }
}

function nameTaken(): ApiException {
  return new ApiException('CATEGORY_NAME_TAKEN', 'A category with this name already exists');
}

function notFound(): ApiException {
  return new ApiException('NOT_FOUND', 'Category not found');
}
