import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPrismaClient } from '../../src/database/prisma-client.js';
import { cleanupAuthData } from '../../src/modules/authentication/auth-cleanup.js';
import { TEST_DATABASE_URL } from './support/test-database.js';

// Pembersihan session dan token (IB-06) terhadap PostgreSQL finora_test. Integration test
// berjalan berurutan per file, sehingga pembersihan tidak mengganggu file lain.

const prisma = createPrismaClient(TEST_DATABASE_URL);
const DAY = 86_400_000;

beforeAll(() => prisma.$connect());
afterAll(() => prisma.$disconnect());

async function createUser(): Promise<string> {
  const user = await prisma.user.create({
    data: {
      email: `cleanup-${randomUUID()}@example.test`,
      displayName: 'Budi',
      passwordHash: 'not-a-real-hash',
      emailVerifiedAt: new Date(),
    },
  });
  return user.id;
}

async function createSession(
  userId: string,
  options: { idleExpiresAt: Date; revokedAt?: Date },
): Promise<string> {
  const session = await prisma.session.create({
    data: {
      userId,
      tokenHash: randomUUID(),
      lastActivityAt: new Date(options.idleExpiresAt.getTime() - 7 * DAY),
      idleExpiresAt: options.idleExpiresAt,
      // Absolute tidak pernah lebih awal dari idle (CHECK sessions_idle_within_absolute_check).
      absoluteExpiresAt: new Date(options.idleExpiresAt.getTime() + DAY),
      revokedAt: options.revokedAt ?? null,
    },
  });
  return session.id;
}

async function createToken(
  userId: string,
  options: { expiresAt: Date; usedAt?: Date },
): Promise<string> {
  const token = await prisma.authToken.create({
    data: {
      userId,
      purpose: 'PASSWORD_RESET',
      tokenHash: randomUUID(),
      expiresAt: options.expiresAt,
      usedAt: options.usedAt ?? null,
    },
  });
  return token.id;
}

async function remainingSessions(ids: string[]): Promise<string[]> {
  const rows = await prisma.session.findMany({ where: { id: { in: ids } }, select: { id: true } });
  return rows.map((row) => row.id).sort();
}

async function remainingTokens(ids: string[]): Promise<string[]> {
  const rows = await prisma.authToken.findMany({
    where: { id: { in: ids } },
    select: { id: true },
  });
  return rows.map((row) => row.id).sort();
}

describe('cleanupAuthData (IB-06)', () => {
  it('deletes revoked and idle-expired sessions and keeps active ones', async () => {
    const now = new Date();
    const userId = await createUser();
    const active = await createSession(userId, { idleExpiresAt: new Date(now.getTime() + DAY) });
    const almostExpired = await createSession(userId, {
      idleExpiresAt: new Date(now.getTime() + 1),
    });
    const revoked = await createSession(userId, {
      idleExpiresAt: new Date(now.getTime() + DAY),
      revokedAt: new Date(now.getTime() - 1000),
    });
    const idleExpired = await createSession(userId, {
      idleExpiresAt: new Date(now.getTime() - DAY),
    });
    // Tepat di batas: aplikasi sudah menolaknya (`idle_expires_at <= now`).
    const expiresNow = await createSession(userId, { idleExpiresAt: now });

    const result = await cleanupAuthData(prisma, now);

    expect(
      await remainingSessions([active, almostExpired, revoked, idleExpired, expiresNow]),
    ).toEqual([active, almostExpired].sort());
    expect(result.sessions).toBeGreaterThanOrEqual(3);
  });

  it('deletes used and expired tokens and keeps active ones', async () => {
    const now = new Date();
    const userId = await createUser();
    const active = await createToken(userId, { expiresAt: new Date(now.getTime() + 3600_000) });
    const used = await createToken(userId, {
      expiresAt: new Date(now.getTime() + 3600_000),
      usedAt: new Date(now.getTime() - 1000),
    });
    const expired = await createToken(userId, { expiresAt: new Date(now.getTime() - 1000) });
    // Dinonaktifkan karena token baru dibuat: `expires_at` = waktu saat itu (DEC-035).
    const invalidated = await createToken(userId, { expiresAt: now });

    const result = await cleanupAuthData(prisma, now);

    expect(await remainingTokens([active, used, expired, invalidated])).toEqual([active]);
    expect(result.tokens).toBeGreaterThanOrEqual(3);
  });

  it('keeps the user and is safe to run again', async () => {
    const now = new Date();
    const userId = await createUser();
    await createSession(userId, { idleExpiresAt: new Date(now.getTime() - DAY) });
    await createToken(userId, { expiresAt: new Date(now.getTime() - 1000) });

    await cleanupAuthData(prisma, now);
    const second = await cleanupAuthData(prisma, now);

    expect(second).toEqual({ sessions: 0, tokens: 0 });
    expect(await prisma.user.count({ where: { id: userId } })).toBe(1);
  });
});
