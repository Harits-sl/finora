import type { PrismaClient } from '../../generated/prisma/client.js';

export interface AuthCleanupResult {
  readonly sessions: number;
  readonly tokens: number;
}

/**
 * Menghapus permanen session dan token yang tidak mungkin dipakai lagi (IB-06; Project Final
 * Rules §6 dan §7: session dan token kedaluwarsa boleh hard delete).
 *
 * - Session: dicabut, atau melewati idle timeout. Absolute timeout tidak perlu diperiksa
 *   terpisah karena `idle_expires_at <= absolute_expires_at` dijaga CHECK constraint, dan
 *   indeks `(idle_expires_at)` dibuat untuk query ini (DEC-046 P-04).
 * - Token: sudah dipakai, atau kedaluwarsa (termasuk token yang dinonaktifkan dengan
 *   `expires_at` = waktu saat itu karena token baru dibuat, DEC-035).
 *
 * Batas waktunya sama dengan pemeriksaan saat request (`<= now` = tidak berlaku), sehingga
 * yang dihapus hanya data yang sudah ditolak aplikasi.
 */
export async function cleanupAuthData(
  prisma: PrismaClient,
  now: Date = new Date(),
): Promise<AuthCleanupResult> {
  const sessions = await prisma.session.deleteMany({
    where: { OR: [{ revokedAt: { not: null } }, { idleExpiresAt: { lte: now } }] },
  });
  const tokens = await prisma.authToken.deleteMany({
    where: { OR: [{ usedAt: { not: null } }, { expiresAt: { lte: now } }] },
  });
  return { sessions: sessions.count, tokens: tokens.count };
}
