import type { UpdateTransactionRequest as UpdateTransactionRequestContract } from '@finora/contracts';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsUUID, ValidateIf } from 'class-validator';
import { LowerCaseUuid } from '../../../common/validation/uuid.js';
import { NoteField } from './note.js';

/** Field finansial tidak didefinisikan sehingga ditolak oleh validasi global (DEC-024). */
export class UpdateTransactionRequest implements UpdateTransactionRequestContract {
  @ApiPropertyOptional({ format: 'uuid' })
  // `null` harus ditolak: kategori wajib (DEC-040).
  @ValidateIf((_, value) => value !== undefined)
  @LowerCaseUuid()
  @IsUUID()
  categoryId?: string;

  @NoteField()
  note?: string | null;
}
