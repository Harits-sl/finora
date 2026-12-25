import type {
  ForgotPasswordRequest as ForgotPasswordRequestContract,
  ResetPasswordRequest as ResetPasswordRequestContract,
  ChangePasswordRequest as ChangePasswordRequestContract,
} from '@finora/contracts';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, Length, MaxLength } from 'class-validator';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../password.js';
import { normalizeEmail } from './normalize.js';
import { EMAIL_MAX_LENGTH } from './register.request.js';

/** `POST /auth/password/forgot`. */
export class ForgotPasswordRequest implements ForgotPasswordRequestContract {
  @ApiProperty({ maxLength: EMAIL_MAX_LENGTH, example: 'budi@example.com' })
  @Transform(normalizeEmail)
  @IsEmail()
  @MaxLength(EMAIL_MAX_LENGTH)
  email!: string;
}

/** `POST /auth/password/reset`. Password baru mengikuti kebijakan registrasi (IB-10). */
export class ResetPasswordRequest implements ResetPasswordRequestContract {
  @ApiProperty({ description: 'Token dari fragment tautan email reset password' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  token!: string;

  @ApiProperty({ minLength: PASSWORD_MIN_LENGTH, maxLength: PASSWORD_MAX_LENGTH })
  @IsString()
  @Length(PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH)
  newPassword!: string;
}

/** `POST /auth/password/change`. */
export class ChangePasswordRequest implements ChangePasswordRequestContract {
  @ApiProperty({ maxLength: PASSWORD_MAX_LENGTH })
  @IsString()
  @IsNotEmpty()
  @MaxLength(PASSWORD_MAX_LENGTH)
  currentPassword!: string;

  @ApiProperty({ minLength: PASSWORD_MIN_LENGTH, maxLength: PASSWORD_MAX_LENGTH })
  @IsString()
  @Length(PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH)
  newPassword!: string;
}
