import { Module } from '@nestjs/common';
import { IdempotencyModule } from '../../common/idempotency/idempotency.module.js';
import { AccountsPostingService } from './accounts-posting.service.js';
import { AccountsReconciliationService } from './accounts-reconciliation.service.js';
import { AccountsController } from './accounts.controller.js';
import { AccountsRepository } from './accounts.repository.js';
import { AccountsService } from './accounts.service.js';

/**
 * Pemilik `accounts`, `ledger_entries`, dan `accounts.balance` (DEC-023): endpoint Accounts,
 * posting service, dan rekonsiliasi. Posting service dan rekonsiliasi diekspor untuk Transactions.
 */
@Module({
  imports: [IdempotencyModule],
  controllers: [AccountsController],
  providers: [
    AccountsRepository,
    AccountsService,
    AccountsPostingService,
    AccountsReconciliationService,
  ],
  exports: [AccountsService, AccountsPostingService, AccountsReconciliationService],
})
export class AccountsModule {}
