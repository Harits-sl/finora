import { Module } from '@nestjs/common';
import { EmailService } from './email.service.js';

// Infrastruktur bersama; dipakai modul Authentication (DEC-034).
@Module({
  providers: [EmailService],
  exports: [EmailService],
})
export class EmailModule {}
