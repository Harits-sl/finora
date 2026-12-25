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

const USER_FIELDS = { id: true, email: true, displayName: true, emailVerifiedAt: true } as const;

/** Persistence untuk `users` dan `auth_tokens` milik modul Authentication. */
@Injectable()
export class AuthenticationRepository {
  constructor(private readonly prisma: PrismaService) {}

  findUserByEmail(email: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { email }, select: USER_FIELDS });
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
