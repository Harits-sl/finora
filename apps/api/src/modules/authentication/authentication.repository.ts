import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { AuthContext } from './session-auth.js';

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

export interface UserProfileRecord extends UserRecord {
  readonly timezone: string;
  readonly createdAt: Date;
}

export interface UserCredentialsRecord extends UserProfileRecord {
  readonly passwordHash: string;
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

/** Persistence untuk `users` dan `sessions` milik modul Authentication. */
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

  /**
   * Menyimpan password hasil reset dalam satu transaction: mengganti hash, mengisi
   * `email_verified_at` bila kosong, dan mencabut seluruh session (DEC-035, DEC-055). Baris user
   * diubah lebih dulu, sehingga login bersamaan yang membacanya menunggu commit. Mengembalikan
   * `false` tanpa mengubah apa pun bila hash lama sudah bukan `expectedHash`.
   */
  setPasswordFromReset(
    userId: string,
    expectedHash: string,
    passwordHash: string,
    now: Date,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        where: { id: userId, passwordHash: expectedHash },
        data: { passwordHash },
      });
      if (count === 0) {
        return false;
      }
      await tx.user.updateMany({
        where: { id: userId, emailVerifiedAt: null },
        data: { emailVerifiedAt: now },
      });
      await tx.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
      return true;
    });
  }

  /**
   * Ganti password dalam satu transaction: mengganti hash dan mencabut seluruh session lain,
   * mempertahankan session saat ini (IB-05). Baris user dikunci, lalu hash lama dan session saat
   * ini diperiksa ulang, sehingga reset atau pencabutan yang terjadi di sela tidak tertimpa.
   */
  changePassword(
    auth: AuthContext,
    expectedHash: string,
    passwordHash: string,
    now: Date,
  ): Promise<'CHANGED' | 'PASSWORD_CHANGED' | 'SESSION_ENDED'> {
    const { userId, sessionId } = auth;
    return this.prisma.$transaction(async (tx) => {
      const [locked] = await tx.$queryRaw<{ password_hash: string }[]>`
        SELECT password_hash FROM users WHERE id = ${userId}::uuid FOR NO KEY UPDATE`;
      const current = await tx.session.count({
        where: { id: sessionId, userId, ...activeSessionWhere(now) },
      });
      if (current === 0) {
        return 'SESSION_ENDED';
      }
      if (locked?.password_hash !== expectedHash) {
        return 'PASSWORD_CHANGED';
      }
      await tx.user.update({ where: { id: userId }, data: { passwordHash } });
      await tx.session.updateMany({
        where: { userId, id: { not: sessionId }, revokedAt: null },
        data: { revokedAt: now },
      });
      return 'CHANGED';
    });
  }

  /** Hash password terbaru; menunggu transaction yang sedang mengganti password user ini. */
  async readPasswordHashForShare(userId: string): Promise<string | undefined> {
    const [row] = await this.prisma.$queryRaw<{ password_hash: string }[]>`
      SELECT password_hash FROM users WHERE id = ${userId}::uuid FOR SHARE`;
    return row?.password_hash;
  }

  async findSessionId(tokenHash: string): Promise<string> {
    const session = await this.prisma.session.findUniqueOrThrow({
      where: { tokenHash },
      select: { id: true },
    });
    return session.id;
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
   * Membuat user. Melempar `EmailTakenError` bila email sudah dipakai, termasuk oleh registrasi
   * bersamaan.
   */
  async createUser(user: NewUser): Promise<UserRecord> {
    try {
      return await this.prisma.user.create({ data: user, select: USER_FIELDS });
    } catch (error) {
      if (isUniqueViolation(error, 'email')) {
        throw new EmailTakenError();
      }
      throw error;
    }
  }

  /**
   * Mengisi `email_verified_at` bila `email` masih milik user tersebut; waktu verifikasi pertama
   * dipertahankan. `false` bila user tidak ada atau emailnya sudah berubah.
   */
  async markEmailVerified(userId: string, email: string, now: Date): Promise<boolean> {
    await this.prisma.user.updateMany({
      where: { id: userId, email, emailVerifiedAt: null },
      data: { emailVerifiedAt: now },
    });
    return (await this.prisma.user.count({ where: { id: userId, email } })) === 1;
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
