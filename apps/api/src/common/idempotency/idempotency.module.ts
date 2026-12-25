import { Module } from '@nestjs/common';
import { IdempotencyService } from './idempotency.service.js';

// Infrastruktur bersama, bukan modul domain (IB-16). Diimpor oleh Accounts dan Transactions di Phase 3.
@Module({
  providers: [IdempotencyService],
  exports: [IdempotencyService],
})
export class IdempotencyModule {}
