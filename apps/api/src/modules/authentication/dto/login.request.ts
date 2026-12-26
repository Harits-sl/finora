import {
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  type LoginRequest as LoginRequestContract,
} from '@finora/contracts';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { HasNoControlCharacters, normalizeEmail } from './normalize.js';

/**
 * `POST /auth/login`. Hanya batas atas yang diperiksa: kebijakan panjang minimum berlaku saat
 * password dibuat, dan login dengan nilai lain cukup gagal sebagai `401` generik.
 */
export class LoginRequest implements LoginRequestContract {
  @ApiProperty({ maxLength: EMAIL_MAX_LENGTH, example: 'budi@example.com' })
  @Transform(normalizeEmail)
  @IsString()
  @IsNotEmpty()
  @MaxLength(EMAIL_MAX_LENGTH)
  @HasNoControlCharacters()
  email!: string;

  @ApiProperty({ maxLength: PASSWORD_MAX_LENGTH })
  @IsString()
  @IsNotEmpty()
  @MaxLength(PASSWORD_MAX_LENGTH)
  password!: string;
}
