import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { createPrismaClient } from '../../src/database/prisma-client.js';
import { seedSystemCategories } from '../../src/database/seed-system-categories.js';
import { assertTestDatabase, TEST_DATABASE_URL } from './support/test-database.js';

// Membangun ulang schema finora_test dari file migration (tanpa `db push`, DEC-046), lalu seed.
export default async function setup(): Promise<void> {
  assertTestDatabase(TEST_DATABASE_URL);

  const client = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await client.connect();
  try {
    await client.query('DROP SCHEMA IF EXISTS public CASCADE');
    await client.query('CREATE SCHEMA public');
  } finally {
    await client.end();
  }

  const apiRoot = fileURLToPath(new URL('../..', import.meta.url));
  execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
    cwd: apiRoot,
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: 'pipe',
  });

  const prisma = createPrismaClient(TEST_DATABASE_URL);
  try {
    await seedSystemCategories(prisma);
  } finally {
    await prisma.$disconnect();
  }
}
