import {
  AuthenticationRegistry,
  SessionCookieProvider,
  type SessionRecord,
} from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import type { SessionRow } from './prisma-session.store.js';
import type { AuthContext } from './session-auth.js';

/** Credential provider cookie session; hasilnya menjadi `request.user` (`AuthContext`). */
@Injectable()
export class SessionAuth extends SessionCookieProvider<AuthContext> {
  constructor(registry: AuthenticationRegistry) {
    super();
    registry.registerProvider(this);
  }

  /** `idle_expires_at` di database ikut ditegakkan, di samping pemeriksaan library. */
  protected validate(session: SessionRecord): AuthContext | null {
    const row = session.extra as SessionRow;
    if (row.idleExpiresAt <= new Date()) {
      return null;
    }
    return { userId: session.userId, sessionId: row.sessionId };
  }
}
