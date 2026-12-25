import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

// Opsi PrismaClient bersama (Prisma 7 memakai driver adapter `pg`), dipakai PrismaService, seed, dan test.
export function prismaClientOptions(databaseUrl: string): { adapter: PrismaPg } {
  return { adapter: new PrismaPg({ connectionString: databaseUrl }) };
}

export function createPrismaClient(databaseUrl: string): PrismaClient {
  return new PrismaClient(prismaClientOptions(databaseUrl));
}
