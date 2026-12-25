import type { DataEnvelope, SessionResponse as SessionResponseContract } from '@finora/contracts';
import { ApiProperty } from '@nestjs/swagger';
import type { SessionSummary } from '../session.service.js';

/** Item `GET /auth/sessions`. Token session tidak pernah dikembalikan. */
export class SessionResponse implements SessionResponseContract {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String, nullable: true })
  userAgent!: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ format: 'date-time' })
  lastActivityAt!: string;

  @ApiProperty()
  isCurrent!: boolean;

  static from(session: SessionSummary): SessionResponse {
    return {
      id: session.id,
      userAgent: session.userAgent,
      createdAt: session.createdAt.toISOString(),
      lastActivityAt: session.lastActivityAt.toISOString(),
      isCurrent: session.isCurrent,
    };
  }
}

export class SessionListEnvelope implements DataEnvelope<SessionResponseContract[]> {
  @ApiProperty({ type: [SessionResponse] })
  data!: SessionResponse[];
}
