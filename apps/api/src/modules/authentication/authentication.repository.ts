import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { type AuthTokenPurpose, Prisma } from '../../generated/prisma/client.js';

export interface UserRecord {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly emailVerifiedAt: Date | null;
}

export interface NewUser {
  readonly email: string;
  readonly displayName: string;
  readonly passwordHash: string;
}

export interface NewToken {
  readonly tokenHash: string;
  readonly expiresAt: Date;
}

export interface UserProfileRecord extends UserRecord {
  readonly timezone: string;
  readonly createdAt: Date;
}

export interface UserCredentialsRecord extends UserProfileRecord {
  readonly passwordHash: string;
}

export interface NewSession {
  readonly userId: string;
  readonly tokenHash: string;
  readonly userAgent: string | null;
  readonly now: Date;
  readonly idleExpiresAt: Date;
  readonly absoluteExpiresAt: Date;
}

export interface SessionRecord {
  readonly id: string;
  readonly userId: string;
  readonly lastActivityAt: Date;
  readonly idleExpiresAt: Date;
  readonly absoluteExpiresAt: Date;
  readonly revokedAt: Date | null;
}

export interface SessionSummaryRecord {
  readonly id: string;
  readonly userAgent: string | null;
  readonly createdAt: Date;
  readonly lastActivityAt: Date;
}

const USER_FIELDS = { id: true, email: true, displayName: true, emailVerifiedAt: true } as const;
const USER_PROFILE_FIELDS = { ...USER_FIELDS, timezone: true, createdAt: true } as const;

/** Session yang belum dicabut dan belum melewati idle maupun absolute timeout pada `now`. */
function activeSessionWhere(now: Date) {
  return {
    revokedAt: null,
    idleExpiresAt: { gt: now },
    absoluteExpiresAt: { gt: now },
  } satisfies Prisma.SessionWhereInput;
}

/** Persistence untuk `users`, `sessions`, dan `auth_tokens` milik modul Authentication. */
@Injectable()
export class AuthenticationRepository {
  constructor(private readonly prisma: PrismaService) {}

  findUserByEmail(email: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { email }, select: USER_FIELDS });
  }

  findUserCredentialsByEmail(email: string): Promise<UserCredentialsRecord | null> {
    return this.prisma.user.findUnique({
      where: { email },
      select: { ...USER_PROFILE_FIELDS, passwordHash: true },
    });
  }

  findUserProfile(userId: string): Promise<UserProfileRecord | null> {
    return this.prisma.user.findUnique({ where: { id: userId }, select: USER_PROFILE_FIELDS });
  }

  findUserCredentialsById(userId: string): Promise<UserCredentialsRecord | null> {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: { ...USER_PROFILE_FIELDS, passwordHash: true },
    });
  }

  /** Pemilik token yang masih dapat dipakai (cocok, belum dipakai, belum kedaluwarsa). */
  async findActiveTokenOwner(
    tokenHash: string,
    purpose: AuthTokenPurpose,
    now: Date,
  ): Promise<UserRecord | null> {
    const token = await this.prisma.authToken.findFirst({
      where: { tokenHash, purpose, usedAt: null, expiresAt: { gt: now } },
      select: { user: { select: USER_FIELDS } },
    });
    return token?.user ?? null;
  }

  /**
   * Reset password dalam satu transaction (api-endpoints.md, DEC-035): memakai token, mengganti
   * password hash, mengisi `email_verified_at` bila kosong, dan mencabut seluruh session aktif.
   * Token dipakai dengan satu UPDATE bersyarat, sehingga hanya satu reset yang berhasil per token.
   * Mengembalikan `false` bila token tidak dapat dipakai; tidak ada yang berubah.
   */
  resetPassword(tokenHash: string, passwordHash: string, now: Date): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const consumed = await tx.authToken.updateManyAndReturn({
        where: { tokenHash, purpose: 'PASSWORD_RESET', usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
        select: { userId: true },
      });
      const token = consumed[0];
      if (!token) {
        return false;
      }
      await tx.user.update({ where: { id: token.userId }, data: { passwordHash } });
      await tx.user.updateMany({
        where: { id: token.userId, emailVerifiedAt: null },
        data: { emailVerifiedAt: now },
      });
      await tx.session.updateMany({
        where: { userId: token.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      return true;
    });
  }

  /**
   * Ganti password dalam satu transaction: mengganti hash dan mencabut seluruh session lain,
   * mempertahankan session saat ini (IB-05).
   */
  async changePassword(
    userId: string,
    currentSessionId: string,
    passwordHash: string,
    now: Date,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { passwordHash } });
      await tx.session.updateMany({
        where: { userId, id: { not: currentSessionId }, revokedAt: null },
        data: { revokedAt: now },
      });
    });
  }

  async createSession(session: NewSession): Promise<{ id: string }> {
    return this.prisma.session.create({
      data: {
        userId: session.userId,
        tokenHash: session.tokenHash,
        userAgent: session.userAgent,
        createdAt: session.now,
        lastActivityAt: session.now,
        idleExpiresAt: session.idleExpiresAt,
        absoluteExpiresAt: session.absoluteExpiresAt,
      },
      select: { id: true },
    });
  }

  findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null> {
    return this.prisma.session.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        lastActivityAt: true,
        idleExpiresAt: true,
        absoluteExpiresAt: true,
        revokedAt: true,
      },
    });
  }

  /**
   * Mencatat aktivitas session (IB-04). Hanya menulis bila `last_activity_at` masih sama dengan
   * nilai yang dibaca, sehingga request bersamaan tidak menulis berulang.
   */
  async touchSession(
    sessionId: string,
    previousActivityAt: Date,
    now: Date,
    idleExpiresAt: Date,
  ): Promise<void> {
    await this.prisma.session.updateMany({
      where: { id: sessionId, lastActivityAt: previousActivityAt, revokedAt: null },
      data: { lastActivityAt: now, idleExpiresAt },
    });
  }

  async revokeSessionByTokenHash(tokenHash: string, now: Date): Promise<void> {
    await this.prisma.session.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: now },
    });
  }

  listActiveSessions(userId: string, now: Date): Promise<SessionSummaryRecord[]> {
    return this.prisma.session.findMany({
      where: { userId, ...activeSessionWhere(now) },
      select: { id: true, userAgent: true, createdAt: true, lastActivityAt: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  /** Mencabut session aktif milik `userId`. `false` bila tidak ada, bukan miliknya, atau tidak aktif. */
  async revokeSession(sessionId: string, userId: string, now: Date): Promise<boolean> {
    const { count } = await this.prisma.session.updateMany({
      where: { id: sessionId, userId, ...activeSessionWhere(now) },
      data: { revokedAt: now },
    });
    return count === 1;
  }

  /**
   * Membuat user beserta token verifikasi pertamanya dalam satu database transaction.
   * Melempar `EmailTakenError` bila email sudah dipakai, termasuk oleh registrasi bersamaan.
   */
  async createUserWithToken(
    user: NewUser,
    purpose: AuthTokenPurpose,
    token: NewToken,
  ): Promise<UserRecord> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({ data: user, select: USER_FIELDS });
        await tx.authToken.create({ data: { userId: created.id, purpose, ...token } });
        return created;
      });
    } catch (error) {
      if (isUniqueViolation(error, 'email')) {
        throw new EmailTakenError();
      }
      throw error;
    }
  }

  /**
   * Menerbitkan token baru dan menonaktifkan token aktif lain dengan `purpose` yang sama (IB-12).
   * Token lama dibuat kedaluwarsa, bukan dihapus: hanya token kedaluwarsa yang boleh hard delete,
   * dan penghapusannya dilakukan CLI pembersihan. Baris user dikunci agar dua permintaan bersamaan
   * tidak meninggalkan dua token aktif.
   */
  async replaceToken(
    userId: string,
    purpose: AuthTokenPurpose,
    token: NewToken,
    now: Date,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      await tx.authToken.updateMany({
        where: { userId, purpose, usedAt: null, expiresAt: { gt: now } },
        data: { expiresAt: now },
      });
      await tx.authToken.create({ data: { userId, purpose, ...token } });
    });
  }

  /**
   * Memakai token verifikasi email dan mengisi `email_verified_at` dalam satu transaction.
   * Token hanya terpakai bila cocok, belum dipakai, dan belum kedaluwarsa; pemeriksaan dan
   * penandaan dilakukan dalam satu UPDATE sehingga token tidak dapat dipakai dua kali bersamaan.
   * Mengembalikan `false` bila token tidak dapat dipakai.
   */
  consumeEmailVerificationToken(tokenHash: string, now: Date): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const consumed = await tx.authToken.updateManyAndReturn({
        where: {
          tokenHash,
          purpose: 'EMAIL_VERIFICATION',
          usedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
        select: { userId: true },
      });
      const token = consumed[0];
      if (!token) {
        return false;
      }
      // Waktu verifikasi pertama dipertahankan bila email sudah terverifikasi lewat jalur lain.
      await tx.user.updateMany({
        where: { id: token.userId, emailVerifiedAt: null },
        data: { emailVerifiedAt: now },
      });
      return true;
    });
  }
}

/** Email sudah terdaftar; ditangani service tanpa mengungkapnya ke klien (DEC-049). */
export class EmailTakenError extends Error {
  constructor() {
    super('Email already registered');
    this.name = 'EmailTakenError';
  }
}

function isUniqueViolation(error: unknown, field: string): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
    return false;
  }
  return JSON.stringify(error.meta ?? {}).includes(field);
}
