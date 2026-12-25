import type {
  ConfirmEmailVerificationRequest as ConfirmEmailVerificationRequestContract,
  ResendEmailVerificationRequest as ResendEmailVerificationRequestContract,
} from '@finora/contracts';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { normalizeEmail } from './normalize.js';
import { EMAIL_MAX_LENGTH } from './register.request.js';

/** `POST /auth/email-verification/confirm`. Isi token diperiksa service dengan pesan generik. */
export class ConfirmEmailVerificationRequest implements ConfirmEmailVerificationRequestContract {
  @ApiProperty({ description: 'Token dari fragment tautan email verifikasi' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  token!: string;
}

/** `POST /auth/email-verification/resend`. */
export class ResendEmailVerificationRequest implements ResendEmailVerificationRequestContract {
  @ApiProperty({ maxLength: EMAIL_MAX_LENGTH, example: 'budi@example.com' })
  @Transform(normalizeEmail)
  @IsEmail()
  @MaxLength(EMAIL_MAX_LENGTH)
  email!: string;
}
