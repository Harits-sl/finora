import {
  AuthenticationStorage,
  type SessionRecord,
  type SessionStore,
} from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { hoursFrom, SESSION_IDLE_TIMEOUT_HOURS } from './auth-token.js';
import { toLibraryId, toStoredHash } from './token-hash.js';

/** Data baris `sessions` yang dibaca bersama session; tidak pernah disimpan balik oleh library. */
export interface SessionRow {
  /** Primary key UUID v7: identitas session di API dan dasar token CSRF (IB-07). */
  readonly sessionId: string;
  readonly idleExpiresAt: Date;
}

interface StoredSession {
  readonly id: string;
  readonly userId: string;
  readonly tokenHash: string;
  readonly userAgent: string | null;
  readonly createdAt: Date;
  readonly lastActivityAt: Date;
  readonly idleExpiresAt: Date;
  readonly absoluteExpiresAt: Date;
}

function idleDeadline(lastActivityAt: Date, absoluteExpiresAt: Date): Date {
  const idle = hoursFrom(lastActivityAt, SESSION_IDLE_TIMEOUT_HOURS);
  return idle < absoluteExpiresAt ? idle : absoluteExpiresAt;
}

function toRecord(row: StoredSession): SessionRecord {
  const extra: SessionRow = { sessionId: row.id, idleExpiresAt: row.idleExpiresAt };
  return {
    id: toLibraryId(row.tokenHash),
    userId: row.userId,
    createdAt: row.createdAt,
    expiresAt: row.absoluteExpiresAt,
    lastActiveAt: row.lastActivityAt,
    ...(row.userAgent === null ? {} : { metadata: { userAgent: row.userAgent } }),
    extra,
  };
}

/**
 * Store session library di atas tabel `sessions`. "Hapus" berarti mengisi `revoked_at`: baris yang
 * dicabut tidak pernah dikembalikan, dan penghapusan permanen dilakukan CLI pembersihan (IB-06).
 */
@Injectable()
export class PrismaSessionStore implements SessionStore {
  constructor(
    private readonly prisma: PrismaService,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ sessions: this });
  }

  async getSession(id: string): Promise<SessionRecord | undefined> {
    const row = await this.prisma.session.findFirst({
      where: { tokenHash: toStoredHash(id), revokedAt: null },
    });
    return row ? toRecord(row) : undefined;
  }

  async createSession(record: SessionRecord): Promise<void> {
    const userAgent = record.metadata?.userAgent;
    await this.prisma.session.create({
      data: {
        userId: record.userId,
        tokenHash: toStoredHash(record.id),
        userAgent: typeof userAgent === 'string' ? userAgent : null,
        createdAt: record.createdAt,
        lastActivityAt: record.lastActiveAt,
        idleExpiresAt: idleDeadline(record.lastActiveAt, record.expiresAt),
        absoluteExpiresAt: record.expiresAt,
      },
    });
  }

  async touchSession(id: string, lastActiveAt: Date): Promise<void> {
    const tokenHash = toStoredHash(id);
    // `absolute_expires_at` tidak pernah berubah, sehingga aman dibaca sebelum UPDATE bersyarat.
    const row = await this.prisma.session.findUnique({
      where: { tokenHash },
      select: { absoluteExpiresAt: true },
    });
    if (!row) {
      return;
    }
    await this.prisma.session.updateMany({
      where: { tokenHash, revokedAt: null, lastActivityAt: { lt: lastActiveAt } },
      data: {
        lastActivityAt: lastActiveAt,
        idleExpiresAt: idleDeadline(lastActiveAt, row.absoluteExpiresAt),
      },
    });
  }

  async deleteSession(id: string): Promise<boolean> {
    const { count } = await this.prisma.session.updateMany({
      where: { tokenHash: toStoredHash(id), revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return count === 1;
  }

  async listUserSessions(userId: string): Promise<SessionRecord[]> {
    const rows = await this.prisma.session.findMany({ where: { userId, revokedAt: null } });
    return rows.map(toRecord);
  }

  async deleteUserSessions(userId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
