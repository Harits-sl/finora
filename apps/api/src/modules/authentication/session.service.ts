import { SessionService as LibrarySessionService } from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import { ApiException } from '../../common/errors/api.exception.js';
import { hashToken } from './auth-token.js';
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

function invalidCredentials(): ApiException {
  return new ApiException('UNAUTHENTICATED', 'Invalid email or password');
}

/** Login, logout, dan pengelolaan session (DEC-009, DEC-035, DEC-055). */
@Injectable()
export class SessionService {
  constructor(
    private readonly repository: AuthenticationRepository,
    private readonly sessions: LibrarySessionService,
  ) {}

  /**
   * Email tidak dikenal tetap menjalankan verifikasi Argon2 terhadap hash dummy (DEC-050).
   * Akun belum terverifikasi dijawab sama dengan password salah, agar login tidak mengungkap
   * apakah sebuah email sudah terdaftar sebelumnya (DEC-055).
   */
  async login(
    email: string,
    password: string,
    userAgent: string | undefined,
    previousToken: string | undefined,
  ): Promise<LoginResult> {
    const user = await this.repository.findUserCredentialsByEmail(email);
    const valid = user
      ? await verifyPassword(user.passwordHash, password)
      : await verifyAgainstDummy(password);
    if (!user || !valid || !user.emailVerifiedAt) {
      throw invalidCredentials();
    }

    // `replacing` mencabut session lama browser ini (pertahanan session fixation).
    const issued = await this.sessions.create(user.id, {
      replacing: previousToken,
      ...(userAgent ? { metadata: { userAgent: userAgent.slice(0, USER_AGENT_MAX_LENGTH) } } : {}),
    });
    // Password bisa diganti atau direset selama verifikasi di atas, setelah session lain dicabut.
    if ((await this.repository.readPasswordHashForShare(user.id)) !== user.passwordHash) {
      await this.sessions.revoke(issued.session.id, { userId: user.id });
      throw invalidCredentials();
    }

    // Disalin eksplisit agar password hash tidak pernah ikut keluar dari service.
    const profile: UserProfileRecord = {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      emailVerifiedAt: user.emailVerifiedAt,
      timezone: user.timezone,
      createdAt: user.createdAt,
    };
    return {
      user: profile,
      token: issued.token,
      sessionId: await this.repository.findSessionId(hashToken(issued.token)),
      expiresAt: issued.session.expiresAt,
    };
  }

  /** Mencabut session perangkat ini bila ada; idempoten. */
  async logout(token: string | undefined): Promise<void> {
    const session = token ? await this.sessions.validate(token) : null;
    if (session) {
      await this.sessions.revoke(session.id, { userId: session.userId });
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
