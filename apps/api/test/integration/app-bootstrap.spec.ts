import 'reflect-metadata';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import type { AppConfig } from '../../src/common/config/app-config.js';
import { configureApp } from '../../src/common/http/configure-app.js';
import { PrismaService } from '../../src/database/prisma.service.js';
import { TEST_DATABASE_URL } from './support/test-database.js';

// AppModule nyata start dengan PostgreSQL finora_test dan PrismaService dapat dipakai.

const config: AppConfig = {
  nodeEnv: 'test',
  port: 0,
  databaseUrl: TEST_DATABASE_URL,
  webOrigin: 'http://localhost:3000',
  csrfSecret: 'x'.repeat(32),
  trustProxy: false,
};

let app: NestExpressApplication;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule.register(config)],
  }).compile();
  app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app, config);
  await app.init();
});

afterAll(async () => {
  await app.close();
});

describe('AppModule', () => {
  it('menyediakan PrismaService yang terhubung ke database', async () => {
    const prisma = app.get(PrismaService);
    const rows = await prisma.$queryRaw<
      { count: bigint }[]
    >`SELECT count(*) AS count FROM categories WHERE user_id IS NULL`;
    expect(Number(rows[0]?.count)).toBe(14);
  });
});
