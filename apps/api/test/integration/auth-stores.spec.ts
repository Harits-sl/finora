import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { AuthenticationStorage, SessionRecord } from '@nestjs/authentication';
import { authenticationStoreContract } from '@nestjs/authentication/testing';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { PrismaService } from '../../src/database/prisma.service.js';
import { PrismaEmailTokenStore } from '../../src/modules/authentication/prisma-email-token.store.js';
import { PrismaSessionStore } from '../../src/modules/authentication/prisma-session.store.js';
import { testConfig } from '../support/test-config.js';

// Contract test bawaan `@nestjs/authentication` terhadap store PostgreSQL FINORA, termasuk kasus
// konkurensi. Adapter di bawah hanya menjembatani dua perbedaan:
// - ID pengguna contract berupa teks `user-<uuid>`; schema FINORA memakai UUID dengan FK ke users.
// - FINORA tidak menyimpan `mfa` dan hanya menyimpan `metadata.userAgent`, sehingga nilai penuh
//   keduanya dikembalikan dari memori. Field lain benar-benar lewat database.

const prisma = new PrismaService(testConfig());
const ignoreRegistration = { registerSource: () => undefined } as unknown as AuthenticationStorage;
const sessions = new PrismaSessionStore(prisma, ignoreRegistration);
const emailTokens = new PrismaEmailTokenStore(prisma, ignoreRegistration);

const userIds = new Map<string, Promise<string>>();
const contractIds = new Map<string, string>();
const unstored = new Map<string, Pick<SessionRecord, 'mfa' | 'metadata'>>();

function realUser(contractId: string): Promise<string> {
  let real = userIds.get(contractId);
  if (!real) {
    real = prisma.user
      .create({
        data: {
          email: `contract-${randomUUID()}@example.test`,
          displayName: 'Contract',
          passwordHash: 'not-a-real-hash',
        },
      })
      .then((user) => {
        contractIds.set(user.id, contractId);
        return user.id;
      });
    userIds.set(contractId, real);
  }
  return real;
}

function toContract(record: SessionRecord): SessionRecord {
  const stored = { ...record };
  delete stored.metadata;
  delete stored.mfa;
  return {
    ...stored,
    userId: contractIds.get(record.userId) ?? record.userId,
    ...unstored.get(record.id),
  };
}

const adapter = () => ({
  sessions: {
    async getSession(id: string) {
      const record = await sessions.getSession(id);
      return record && toContract(record);
    },
    async createSession(record: SessionRecord) {
      const { mfa, metadata } = record;
      unstored.set(record.id, { ...(mfa && { mfa }), ...(metadata && { metadata }) });
      await sessions.createSession({ ...record, userId: await realUser(record.userId) });
    },
    touchSession: (id: string, lastActiveAt: Date) => sessions.touchSession(id, lastActiveAt),
    deleteSession: (id: string) => sessions.deleteSession(id),
    async listUserSessions(userId: string) {
      return (await sessions.listUserSessions(await realUser(userId))).map(toContract);
    },
    async deleteUserSessions(userId: string) {
      await sessions.deleteUserSessions(await realUser(userId));
    },
  },
  emailTokens: {
    async saveEmailToken(record: Parameters<PrismaEmailTokenStore['saveEmailToken']>[0]) {
      await emailTokens.saveEmailToken({ ...record, userId: await realUser(record.userId) });
    },
    async consumeEmailToken(...args: Parameters<PrismaEmailTokenStore['consumeEmailToken']>) {
      const record = await emailTokens.consumeEmailToken(...args);
      return record && { ...record, userId: contractIds.get(record.userId) ?? record.userId };
    },
    async deleteUserEmailTokens(
      userId: string,
      purpose: Parameters<PrismaEmailTokenStore['deleteUserEmailTokens']>[1],
    ) {
      await emailTokens.deleteUserEmailTokens(await realUser(userId), purpose);
    },
  },
});

beforeAll(async () => {
  await prisma.$connect();
  // Kasus contract memakai waktu tetap di masa lalu; token sisa file lain tidak boleh mengganggu.
  await prisma.authToken.deleteMany();
});
afterAll(() => prisma.$disconnect());

describe('store @nestjs/authentication', () => {
  for (const contractCase of authenticationStoreContract(adapter, {
    contracts: ['sessions', 'emailTokens'],
    concurrent: true,
  })) {
    it(contractCase.name, () => contractCase.run());
  }
});
