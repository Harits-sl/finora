import { createPrismaClient } from './prisma-client.js';
import { seedSystemCategories } from './seed-system-categories.js';

// Entry point seed data wajib aplikasi; dijalankan di semua environment termasuk produksi (DEC-046 P-10).
async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required');
  }
  const prisma = createPrismaClient(databaseUrl);
  try {
    await seedSystemCategories(prisma);
    console.log('Seed selesai: system categories.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
