import {
  DISPLAY_NAME_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  type RegisterRequest as RegisterRequestContract,
  SINGLE_LINE_TEXT_PATTERN,
} from '@finora/contracts';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, MaxLength } from 'class-validator';
import { HasNoControlCharacters, normalizeEmail, trimString } from './normalize.js';

/** `POST /auth/register` (api-endpoints.md, DEC-049, DEC-050). */
export class RegisterRequest implements RegisterRequestContract {
  @ApiProperty({ maxLength: EMAIL_MAX_LENGTH, example: 'budi@example.com' })
  @Transform(normalizeEmail)
  @IsEmail()
  @MaxLength(EMAIL_MAX_LENGTH)
  email!: string;

  @ApiProperty({ minLength: PASSWORD_MIN_LENGTH, maxLength: PASSWORD_MAX_LENGTH })
  @IsString()
  @Length(PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH)
  password!: string;

  @ApiProperty({
    minLength: 1,
    maxLength: DISPLAY_NAME_MAX_LENGTH,
    pattern: SINGLE_LINE_TEXT_PATTERN,
    example: 'Budi',
  })
  @Transform(trimString)
  @IsString()
  @Length(1, DISPLAY_NAME_MAX_LENGTH)
  @HasNoControlCharacters()
  displayName!: string;
}
