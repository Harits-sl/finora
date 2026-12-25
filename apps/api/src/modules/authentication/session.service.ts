import { Injectable } from '@nestjs/common';
import { ApiException } from '../../common/errors/api.exception.js';
import {
  generateToken,
  hashToken,
  hoursFrom,
  SESSION_ABSOLUTE_TIMEOUT_HOURS,
  SESSION_ACTIVITY_INTERVAL_MS,
  SESSION_IDLE_TIMEOUT_HOURS,
} from './auth-token.js';
import {
  AuthenticationRepository,
  type SessionSummaryRecord,
  type UserProfileRecord,
} from './authentication.repository.js';
import { verifyAgainstDummy, verifyPassword } from './password.js';
import type { AuthContext } from './session-auth.js';

// Batas panjang user agent yang disimpan, agar header besar tidak membengkakkan tabel sessions.
const USER_AGENT_MAX_LENGTH = 512;

export interface LoginResult {
  readonly user: UserProfileRecord;
  /** Token mentah untuk cookie; database hanya menyimpan hash-nya (IB-02). */
  readonly token: string;
  /** Dasar token CSRF (IB-07). */
  readonly sessionId: string;
  readonly expiresAt: Date;
}

export interface SessionSummary extends SessionSummaryRecord {
  readonly isCurrent: boolean;
}

/** Login, validasi session, logout, dan pengelolaan session (DEC-009, DEC-035, IB-02–04). */
@Injectable()
export class SessionService {
  constructor(private readonly repository: AuthenticationRepository) {}

  /**
   * Email tidak dikenal tetap menjalankan verifikasi Argon2 terhadap hash dummy (DEC-050).
   * `EMAIL_NOT_VERIFIED` hanya setelah password terbukti benar (DEC-035).
   */
  async login(
    email: string,
    password: string,
    userAgent: string | undefined,
  ): Promise<LoginResult> {
    const user = await this.repository.findUserCredentialsByEmail(email);
    const valid = user
      ? await verifyPassword(user.passwordHash, password)
      : await verifyAgainstDummy(password);
    if (!user || !valid) {
      throw new ApiException('UNAUTHENTICATED', 'Invalid email or password');
    }
    if (!user.emailVerifiedAt) {
      throw new ApiException('EMAIL_NOT_VERIFIED', 'Email address has not been verified');
    }

    const now = new Date();
    const { token, tokenHash } = generateToken();
    const absoluteExpiresAt = hoursFrom(now, SESSION_ABSOLUTE_TIMEOUT_HOURS);
    const session = await this.repository.createSession({
      userId: user.id,
      tokenHash,
      userAgent: userAgent ? userAgent.slice(0, USER_AGENT_MAX_LENGTH) : null,
      now,
      idleExpiresAt: hoursFrom(now, SESSION_IDLE_TIMEOUT_HOURS),
      absoluteExpiresAt,
    });

    // Disalin eksplisit agar password hash tidak pernah ikut keluar dari service.
    const profile: UserProfileRecord = {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      emailVerifiedAt: user.emailVerifiedAt,
      timezone: user.timezone,
      createdAt: user.createdAt,
    };
    return { user: profile, token, sessionId: session.id, expiresAt: absoluteExpiresAt };
  }

  /**
   * Mengembalikan identitas untuk token session yang aktif, atau `null`. Aktivitas memperpanjang
   * idle timeout paling sering tiap 5 menit dan tidak pernah melewati absolute timeout (IB-04).
   */
  async authenticate(token: string): Promise<AuthContext | null> {
    const now = new Date();
    const session = await this.repository.findSessionByTokenHash(hashToken(token));
    if (
      !session ||
      session.revokedAt ||
      session.idleExpiresAt <= now ||
      session.absoluteExpiresAt <= now
    ) {
      return null;
    }

    if (now.getTime() - session.lastActivityAt.getTime() >= SESSION_ACTIVITY_INTERVAL_MS) {
      const idle = hoursFrom(now, SESSION_IDLE_TIMEOUT_HOURS);
      const idleExpiresAt = idle < session.absoluteExpiresAt ? idle : session.absoluteExpiresAt;
      await this.repository.touchSession(session.id, session.lastActivityAt, now, idleExpiresAt);
    }

    return { userId: session.userId, sessionId: session.id };
  }

  /** Mencabut session perangkat ini bila ada; idempoten. */
  async logout(token: string | undefined): Promise<void> {
    if (token) {
      await this.repository.revokeSessionByTokenHash(hashToken(token), new Date());
    }
  }

  async currentUser(auth: AuthContext): Promise<UserProfileRecord> {
    const user = await this.repository.findUserProfile(auth.userId);
    if (!user) {
      // User tidak dapat dihapus selama memiliki session (FK RESTRICT); ini tidak seharusnya terjadi.
      throw new ApiException('UNAUTHENTICATED', 'Authentication required');
    }
    return user;
  }

  async listSessions(auth: AuthContext): Promise<SessionSummary[]> {
    const sessions = await this.repository.listActiveSessions(auth.userId, new Date());
    return sessions.map((session) => ({ ...session, isCurrent: session.id === auth.sessionId }));
  }

  /**
   * Mencabut session milik pengguna. Session milik pengguna lain, tidak ada, atau sudah tidak
   * aktif → `404`, agar keberadaannya tidak terungkap (api-overview.md).
   * Mengembalikan `true` bila yang dicabut adalah session saat ini.
   */
  async revokeSession(auth: AuthContext, sessionId: string): Promise<{ wasCurrent: boolean }> {
    const revoked = await this.repository.revokeSession(sessionId, auth.userId, new Date());
    if (!revoked) {
      throw new ApiException('NOT_FOUND', 'Session not found');
    }
    return { wasCurrent: sessionId === auth.sessionId };
  }
}
