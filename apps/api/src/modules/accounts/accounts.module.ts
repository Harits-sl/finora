import { Module } from '@nestjs/common';
import { AccountsPostingService } from './accounts-posting.service.js';
import { AccountsReconciliationService } from './accounts-reconciliation.service.js';

/**
 * Pemilik `accounts`, `ledger_entries`, dan `accounts.balance` (DEC-023). Tahap 3.1 hanya memuat
 * posting service dan rekonsiliasi; endpoint Accounts menyusul di tahap 3.2.
 */
@Module({
  providers: [AccountsPostingService, AccountsReconciliationService],
  exports: [AccountsPostingService, AccountsReconciliationService],
})
export class AccountsModule {}
