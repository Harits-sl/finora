import type { DataEnvelope, UserResponse as UserResponseContract } from '@finora/contracts';
import { ApiProperty } from '@nestjs/swagger';
import type { UserProfileRecord } from '../authentication.repository.js';

/** Objek user untuk `login` dan `me` (DEC-050). */
export class UserResponse implements UserResponseContract {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  email!: string;

  @ApiProperty()
  displayName!: string;

  @ApiProperty()
  isEmailVerified!: boolean;

  @ApiProperty({ example: 'Asia/Jakarta' })
  timezone!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  static from(user: UserProfileRecord): UserResponse {
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      isEmailVerified: user.emailVerifiedAt !== null,
      timezone: user.timezone,
      createdAt: user.createdAt.toISOString(),
    };
  }
}

export class UserEnvelope implements DataEnvelope<UserResponseContract> {
  @ApiProperty({ type: UserResponse })
  data!: UserResponse;
}
