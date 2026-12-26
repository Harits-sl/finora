import type { CreateTransferRequest as CreateTransferRequestContract } from '@finora/contracts';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { IsMoneyString } from '../../../common/money/money.js';
import { IsInstant } from '../../../common/validation/date.js';
import { LowerCaseUuid } from '../../../common/validation/uuid.js';
import { NoteField } from './note.js';

export class CreateTransferRequest implements CreateTransferRequestContract {
  @ApiProperty({ format: 'uuid' })
  @LowerCaseUuid()
  @IsUUID()
  fromAccountId!: string;

  @ApiProperty({ format: 'uuid', description: 'Harus berbeda dari fromAccountId' })
  @LowerCaseUuid()
  @IsUUID()
  toAccountId!: string;

  @ApiProperty({ example: '50000.0000', description: 'Lebih dari 0 (DEC-030)' })
  @IsMoneyString()
  amount!: string;

  @ApiPropertyOptional({ format: 'date-time', description: 'Default waktu server' })
  @IsOptional()
  @IsInstant()
  occurredAt?: string;

  @NoteField()
  note?: string | null;
}
