import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import type { AppConfig } from '../../src/common/config/app-config.js';
import { ApiException } from '../../src/common/errors/api.exception.js';
import { IdempotencyModule } from '../../src/common/idempotency/idempotency.module.js';
import {
  IdempotencyService,
  type IdempotentWorkResult,
} from '../../src/common/idempotency/idempotency.service.js';
import { PrismaService } from '../../src/database/prisma.service.js';
import type { Prisma } from '../../src/generated/prisma/client.js';
import { TEST_DATABASE_URL } from './support/test-database.js';

// Perilaku idempotency (api-overview.md, DEC-033, DEC-047 IB-16 sampai IB-19) terhadap PostgreSQL nyata.
// Pekerjaan bisnis contoh: membuat rekening, sehingga efeknya dapat dihitung di database.

const config: AppConfig = {
  nodeEnv: 'test',
  port: 0,
  databaseUrl: TEST_DATABASE_URL,
  webOrigin: 'http://localhost:3000',
  csrfSecret: 'x'.repeat(32),
  trustProxy: false,
};

let service: IdempotencyService;
let prisma: PrismaService;
let close: () => Promise<void>;
let userId: string;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule.register(config), IdempotencyModule],
  }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  await app.init();
  service = app.get(IdempotencyService);
  prisma = app.get(PrismaService);
  close = () => app.close();
});

afterAll(() => close());

beforeEach(async () => {
  const user = await prisma.user.create({
    data: {
      email: `idem-${randomUUID()}@example.test`,
      displayName: 'Idempotency',
      passwordHash: 'hash',
    },
  });
  userId = user.id;
});

interface AccountResponse {
  data: { id: string; name: string };
}

let workCalls = 0;

function createAccount(
  name: string,
  delayMs = 0,
): (tx: Prisma.TransactionClient) => Promise<IdempotentWorkResult<AccountResponse>> {
  return async (tx) => {
    workCalls += 1;
    const account = await tx.account.create({ data: { userId, name, type: 'CASH' } });
    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    return { resourceId: account.id, responseBody: { data: { id: account.id, name } } };
  };
}

function accountCount(): Promise<number> {
  return prisma.account.count({ where: { userId } });
}

describe('IdempotencyService', () => {
  it('key baru: menjalankan operasi dan menyimpan respons 201', async () => {
    const key = randomUUID();
    const outcome = await service.execute(
      { userId, operation: 'CREATE_ACCOUNT', key, body: { name: 'Dompet' } },
      createAccount('Dompet'),
    );

    expect(outcome.replayed).toBe(false);
    const record = await prisma.idempotencyKey.findUniqueOrThrow({
      where: { userId_operation_key: { userId, operation: 'CREATE_ACCOUNT', key } },
    });
    expect(record.responseStatus).toBe(201);
    expect(record.resourceId).toBe(outcome.responseBody.data.id);
    expect(record.responseBody).toEqual(outcome.responseBody);
    expect(record.requestHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('key sama, payload sama (urutan field berbeda): replay tanpa menjalankan ulang', async () => {
    const key = randomUUID();
    const first = await service.execute(
      { userId, operation: 'CREATE_ACCOUNT', key, body: { name: 'Dompet', type: 'CASH' } },
      createAccount('Dompet'),
    );
    const callsBefore = workCalls;
    const second = await service.execute(
      { userId, operation: 'CREATE_ACCOUNT', key, body: { type: 'CASH', name: 'Dompet' } },
      createAccount('Dompet'),
    );

    expect(workCalls).toBe(callsBefore);
    expect(second).toEqual({ responseBody: first.responseBody, replayed: true });
    expect(await accountCount()).toBe(1);
  });

  it('key sama, payload berbeda: 409 IDEMPOTENCY_KEY_REUSED tanpa efek', async () => {
    const key = randomUUID();
    await service.execute(
      { userId, operation: 'CREATE_ACCOUNT', key, body: { name: 'Dompet' } },
      createAccount('Dompet'),
    );

    const attempt = service.execute(
      { userId, operation: 'CREATE_ACCOUNT', key, body: { name: 'Bank' } },
      createAccount('Bank'),
    );
    await expect(attempt).rejects.toBeInstanceOf(ApiException);
    await expect(attempt).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED', status: 409 });
    expect(await accountCount()).toBe(1);
  });

  it('key berlaku per pengguna dan per operasi', async () => {
    const key = randomUUID();
    await service.execute(
      { userId, operation: 'CREATE_ACCOUNT', key, body: { name: 'Dompet' } },
      createAccount('Dompet'),
    );
    const otherOperation = await service.execute(
      { userId, operation: 'CREATE_TRANSFER', key, body: { name: 'Dompet' } },
      createAccount('Dompet'),
    );
    expect(otherOperation.replayed).toBe(false);
    expect(await accountCount()).toBe(2);

    const otherUser = await prisma.user.create({
      data: { email: `idem-${randomUUID()}@example.test`, displayName: 'Lain', passwordHash: 'h' },
    });
    const outcome = await service.execute(
      { userId: otherUser.id, operation: 'CREATE_ACCOUNT', key, body: { name: 'Dompet' } },
      async (tx) => {
        const account = await tx.account.create({
          data: { userId: otherUser.id, name: 'Dompet', type: 'CASH' },
        });
        return { resourceId: account.id, responseBody: { id: account.id } };
      },
    );
    expect(outcome.replayed).toBe(false);
  });

  it('operasi gagal: tidak ada record maupun efek bisnis; retry diproses ulang (IB-19)', async () => {
    const key = randomUUID();
    const failing = service.execute(
      { userId, operation: 'CREATE_ACCOUNT', key, body: { name: 'Dompet' } },
      async (tx) => {
        await tx.account.create({ data: { userId, name: 'Dompet', type: 'CASH' } });
        throw new ApiException('INSUFFICIENT_BALANCE');
      },
    );
    await expect(failing).rejects.toMatchObject({ code: 'INSUFFICIENT_BALANCE' });
    expect(await accountCount()).toBe(0);
    expect(
      await prisma.idempotencyKey.count({ where: { userId, operation: 'CREATE_ACCOUNT', key } }),
    ).toBe(0);

    const retry = await service.execute(
      { userId, operation: 'CREATE_ACCOUNT', key, body: { name: 'Dompet' } },
      createAccount('Dompet'),
    );
    expect(retry.replayed).toBe(false);
    expect(await accountCount()).toBe(1);
  });

  it('request bersamaan dengan key sama: operasi hanya dieksekusi sekali', async () => {
    const key = randomUUID();
    const request = { userId, operation: 'CREATE_ACCOUNT' as const, key, body: { name: 'Dompet' } };
    const callsBefore = workCalls;

    const outcomes = await Promise.all(
      Array.from({ length: 5 }, () => service.execute(request, createAccount('Dompet', 200))),
    );

    expect(workCalls - callsBefore).toBe(1);
    expect(await accountCount()).toBe(1);
    expect(outcomes.filter((outcome) => !outcome.replayed)).toHaveLength(1);
    const ids = new Set(outcomes.map((outcome) => outcome.responseBody.data.id));
    expect(ids.size).toBe(1);
  });
});
