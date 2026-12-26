import { NOTE_MAX_LENGTH, NOTE_PATTERN } from '@finora/contracts';
import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

/** `note` opsional; string kosong sama dengan `null` (tanpa catatan). */
export function NoteField(): PropertyDecorator {
  return applyDecorators(
    ApiPropertyOptional({
      type: String,
      nullable: true,
      maxLength: NOTE_MAX_LENGTH,
      pattern: NOTE_PATTERN,
    }),
    IsOptional(),
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? value.trim() || null : value,
    ),
    IsString(),
    MaxLength(NOTE_MAX_LENGTH),
    Matches(new RegExp(NOTE_PATTERN, 'u'), {
      message: '$property must not contain emoji, invisible, or control characters',
    }),
  );
}
