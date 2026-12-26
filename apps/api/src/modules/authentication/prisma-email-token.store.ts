import {
  AuthenticationStorage,
  type EmailTokenPurpose,
  type EmailTokenRecord,
  type EmailTokenStore,
} from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import type { AuthTokenPurpose } from '../../generated/prisma/client.js';
import { toStoredHash } from './token-hash.js';

const PURPOSES: Readonly<Record<EmailTokenPurpose, AuthTokenPurpose>> = {
  'password-reset': 'PASSWORD_RESET',
  'email-verification': 'EMAIL_VERIFICATION',
};

interface ConsumedRow {
  readonly user_id: string;
  readonly email: string;
  readonly fingerprint: string | null;
  readonly created_at: Date;
  readonly expires_at: Date;
}

/** Store token verifikasi dan reset library di atas tabel `auth_tokens` (IB-12). */
@Injectable()
export class PrismaEmailTokenStore implements EmailTokenStore {
  constructor(
    private readonly prisma: PrismaService,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ emailTokens: this });
  }

  async saveEmailToken(record: EmailTokenRecord): Promise<void> {
    await this.prisma.authToken.create({
      data: {
        userId: record.userId,
        purpose: PURPOSES[record.purpose],
        tokenHash: toStoredHash(record.id),
        email: record.email,
        fingerprint: record.fingerprint ?? null,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
      },
    });
    await this.prisma.authToken.deleteMany({ where: { expiresAt: { lte: record.createdAt } } });
  }

  /** Satu `DELETE … RETURNING`, sehingga sebuah tautan hanya dapat dipakai sekali. */
  async consumeEmailToken(
    id: string,
    purpose: EmailTokenPurpose,
  ): Promise<EmailTokenRecord | undefined> {
    const [row] = await this.prisma.$queryRaw<ConsumedRow[]>`
      DELETE FROM auth_tokens
      WHERE token_hash = ${toStoredHash(id)}
        AND purpose = ${PURPOSES[purpose]}::auth_token_purpose
      RETURNING user_id, email, fingerprint, created_at, expires_at`;
    if (!row) {
      return undefined;
    }
    return {
      id,
      purpose,
      userId: row.user_id,
      email: row.email,
      ...(row.fingerprint === null ? {} : { fingerprint: row.fingerprint }),
      createdAt: row.created_at,
      expiresAt: row.expires_at,
    };
  }

  async deleteUserEmailTokens(userId: string, purpose: EmailTokenPurpose): Promise<void> {
    await this.prisma.authToken.deleteMany({ where: { userId, purpose: PURPOSES[purpose] } });
  }

  /**
   * Menonaktifkan token lain yang lebih lama dengan pemilik dan tujuan yang sama (IB-12). Hanya
   * yang lebih lama, sehingga dua permintaan bersamaan tetap menyisakan tepat satu token.
   */
  async supersedeOlder(tokenHash: string): Promise<void> {
    const current = await this.prisma.authToken.findUnique({ where: { tokenHash } });
    if (!current) {
      return;
    }
    const { id, userId, purpose, createdAt } = current;
    await this.prisma.authToken.deleteMany({
      where: {
        userId,
        purpose,
        OR: [{ createdAt: { lt: createdAt } }, { createdAt, id: { lt: id } }],
      },
    });
  }
}
