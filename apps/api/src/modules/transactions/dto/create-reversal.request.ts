import {
  type CreateReversalRequest as CreateReversalRequestContract,
  NOTE_PATTERN,
  REASON_MAX_LENGTH,
} from '@finora/contracts';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

/** Aturan karakter `reason` sama dengan `note`, tetapi wajib diisi. */
export class CreateReversalRequest implements CreateReversalRequestContract {
  @ApiProperty({ minLength: 1, maxLength: REASON_MAX_LENGTH, pattern: NOTE_PATTERN })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(REASON_MAX_LENGTH)
  @Matches(new RegExp(NOTE_PATTERN, 'u'), {
    message: '$property must not contain emoji, invisible, or control characters',
  })
  reason!: string;
}
