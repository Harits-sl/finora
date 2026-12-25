import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'prisma/config';

// Prisma 7 tidak memuat .env otomatis. File .env lokal berada di root monorepo (development-setup.md).
// Di CI dan produksi, DATABASE_URL datang dari environment proses.
const rootEnvFile = fileURLToPath(new URL('../../.env', import.meta.url));
if (!process.env.DATABASE_URL && existsSync(rootEnvFile)) {
  process.loadEnvFile(rootEnvFile);
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Tidak memakai env() agar `prisma generate` tetap berjalan tanpa DATABASE_URL.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
