import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPrismaClient } from '../../src/database/prisma-client.js';
import { seedSystemCategories } from '../../src/database/seed-system-categories.js';
import { SYSTEM_CATEGORIES } from '../../src/database/system-categories.js';
import { TEST_DATABASE_URL } from './support/test-database.js';

const prisma = createPrismaClient(TEST_DATABASE_URL);

beforeAll(() => prisma.$connect());
afterAll(() => prisma.$disconnect());

describe('seed system categories (DEC-046 P-10)', () => {
  it('menghasilkan tepat daftar seed di catalog', async () => {
    const rows = await prisma.category.findMany({
      where: { userId: null },
      select: { systemKey: true, type: true, name: true },
    });
    const expected = SYSTEM_CATEGORIES.map(({ systemKey, type, name }) => ({
      systemKey,
      type,
      name,
    }));
    expect(rows).toHaveLength(14);
    expect(rows).toEqual(expect.arrayContaining(expected));
  });

  it('aman dijalankan ulang dan memulihkan nama tanpa mengubah identitas', async () => {
    const before = await prisma.category.findUniqueOrThrow({ where: { systemKey: 'HEALTH' } });
    await prisma.category.update({ where: { id: before.id }, data: { name: 'Nama Lama' } });

    await seedSystemCategories(prisma);

    const after = await prisma.category.findUniqueOrThrow({ where: { systemKey: 'HEALTH' } });
    expect(after.id).toBe(before.id);
    expect(after.name).toBe('Kesehatan');
    expect(await prisma.category.count({ where: { userId: null } })).toBe(14);
  });
});

describe('Prisma Client dengan driver adapter pg', () => {
  it('membaca UUID v7, Decimal, enum, dan default database', async () => {
    const user = await prisma.user.create({
      data: {
        email: `client-${randomUUID()}@example.test`,
        displayName: 'Client Test',
        passwordHash: 'hash',
      },
    });
    try {
      const account = await prisma.account.create({
        data: { userId: user.id, name: 'Bank', type: 'E_WALLET', balance: '1234.5678' },
      });
      expect(user.id[14]).toBe('7');
      expect(user.timezone).toBe('Asia/Jakarta');
      expect(account.currencyCode).toBe('IDR');
      expect(account.type).toBe('E_WALLET');
      expect(account.balance.toFixed(4)).toBe('1234.5678');
      await prisma.account.delete({ where: { id: account.id } });
    } finally {
      await prisma.user.delete({ where: { id: user.id } });
    }
  });
});
