import {
  type CreateTransactionRequest as CreateTransactionRequestContract,
  TRANSACTION_TYPES,
  type TransactionType,
} from '@finora/contracts';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { LowerCaseUuid } from '../../../common/validation/uuid.js';
import { IsMoneyString } from '../../../common/money/money.js';
import { IsInstant } from '../../../common/validation/date.js';
import { NoteField } from './note.js';

export class CreateTransactionRequest implements CreateTransactionRequestContract {
  @ApiProperty({ format: 'uuid' })
  @LowerCaseUuid()
  @IsUUID()
  accountId!: string;

  @ApiProperty({ format: 'uuid' })
  @LowerCaseUuid()
  @IsUUID()
  categoryId!: string;

  @ApiProperty({ enum: TRANSACTION_TYPES })
  @IsIn(TRANSACTION_TYPES)
  type!: TransactionType;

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
