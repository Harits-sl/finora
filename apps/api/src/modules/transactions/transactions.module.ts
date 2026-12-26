import { Module } from '@nestjs/common';
import { CategoriesController } from './categories/categories.controller.js';
import { CategoriesRepository } from './categories/categories.repository.js';
import { CategoriesService } from './categories/categories.service.js';

/**
 * Pemilik `transactions`, `transfers`, `reversals`, `categories`, dan `hidden_categories`
 * (DEC-023). Categories adalah sub-domain Transactions untuk MVP (DEC-006).
 */
@Module({
  controllers: [CategoriesController],
  providers: [CategoriesRepository, CategoriesService],
})
export class TransactionsModule {}
