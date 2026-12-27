import { Module } from '@nestjs/common';
import { IdempotencyModule } from '../../common/idempotency/idempotency.module.js';
import { AccountsModule } from '../accounts/accounts.module.js';
import { ReversalsRepository } from './reversals.repository.js';
import { ReversalsService } from './reversals.service.js';
import { TransactionsController } from './transactions.controller.js';
import { TransactionsRepository } from './transactions.repository.js';
import { TransactionsService } from './transactions.service.js';
import { TransfersController } from './transfers.controller.js';
import { TransfersRepository } from './transfers.repository.js';
import { TransfersService } from './transfers.service.js';
import { CategoriesController } from './categories/categories.controller.js';
import { CategoriesRepository } from './categories/categories.repository.js';
import { CategoriesService } from './categories/categories.service.js';

/**
 * Pemilik `transactions`, `transfers`, `reversals`, `categories`, dan `hidden_categories`
 * (DEC-023). Categories adalah sub-domain Transactions untuk MVP (DEC-006).
 */
@Module({
  imports: [AccountsModule, IdempotencyModule],
  controllers: [CategoriesController, TransactionsController, TransfersController],
  providers: [
    ReversalsRepository,
    ReversalsService,
    CategoriesRepository,
    CategoriesService,
    TransactionsRepository,
    TransactionsService,
    TransfersRepository,
    TransfersService,
  ],
})
export class TransactionsModule {}
