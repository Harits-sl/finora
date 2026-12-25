import 'reflect-metadata';
import { Controller, Post } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AppConfig } from '../../src/common/config/app-config.js';
import { configureApp } from '../../src/common/http/configure-app.js';
import { IdempotencyKey } from '../../src/common/idempotency/idempotency-key.decorator.js';

// Header Idempotency-Key (IB-17, DEC-027): wajib, 1–255 karakter ASCII terlihat.

@Controller('things')
class ThingsController {
  @Post()
  create(@IdempotencyKey() key: string): { key: string } {
    return { key };
  }
}

const config: AppConfig = {
  nodeEnv: 'test',
  port: 0,
  databaseUrl: 'postgresql://unused',
  webOrigin: 'http://localhost:3000',
  csrfSecret: 'x'.repeat(32),
  trustProxy: false,
};

let app: NestExpressApplication;
let url: string;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ controllers: [ThingsController] }).compile();
  app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app, config);
  await app.listen(0, '127.0.0.1');
  url = `${await app.getUrl()}/api/v1/things`;
});

afterAll(() => app.close());

function post(headers: Record<string, string> = {}): Promise<Response> {
  return fetch(url, { method: 'POST', headers });
}

describe('@IdempotencyKey()', () => {
  it('meneruskan key yang valid, termasuk UUID dari crypto.randomUUID()', async () => {
    const key = crypto.randomUUID();
    const response = await post({ 'Idempotency-Key': key });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ key });
  });

  it('menerima panjang maksimum 255 karakter', async () => {
    expect((await post({ 'Idempotency-Key': 'k'.repeat(255) })).status).toBe(201);
  });

  it('header tidak ada → 400 VALIDATION_ERROR', async () => {
    const response = await post();
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: 'VALIDATION_ERROR',
      errors: { 'Idempotency-Key': ['Idempotency-Key header is required'] },
    });
  });

  it.each([
    ['terlalu panjang', 'k'.repeat(256)],
    ['mengandung spasi', 'key with space'],
  ])('format salah (%s) → 400 VALIDATION_ERROR', async (_label, key) => {
    const response = await post({ 'Idempotency-Key': key });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: 'VALIDATION_ERROR',
      errors: {
        'Idempotency-Key': [
          'Idempotency-Key must be 1-255 visible ASCII characters without spaces',
        ],
      },
    });
  });
});
