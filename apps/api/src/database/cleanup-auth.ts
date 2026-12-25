import { cleanupAuthData } from '../modules/authentication/auth-cleanup.js';
import { createPrismaClient } from './prisma-client.js';

// Entry point pembersihan session dan token; dijalankan cron VPS harian, bukan scheduler di
// dalam proses aplikasi (IB-06). Aman dijalankan berulang kali dan bersamaan dengan API.
async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required');
  }
  const prisma = createPrismaClient(databaseUrl);
  try {
    const result = await cleanupAuthData(prisma);
    console.log(
      `Pembersihan selesai: ${result.sessions} session dan ${result.tokens} token dihapus.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
