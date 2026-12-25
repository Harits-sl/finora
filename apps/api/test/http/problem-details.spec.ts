import 'reflect-metadata';
import { Body, Controller, Get, Post } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { IsInt, IsString, Min } from 'class-validator';
import { afterEach, describe, expect, it } from 'vitest';
import type { AppConfig } from '../../src/common/config/app-config.js';
import { ApiException } from '../../src/common/errors/api.exception.js';
import { configureApp } from '../../src/common/http/configure-app.js';

// Menguji setup HTTP nyata (configureApp) dengan controller khusus test.

class CreateThingDto {
  @IsString()
  name!: string;

  @IsInt()
  @Min(1)
  quantity!: number;
}

@Controller('things')
class ThingsController {
  @Post()
  create(@Body() body: CreateThingDto): { data: CreateThingDto } {
    return { data: body };
  }

  @Get('insufficient')
  insufficient(): never {
    throw new ApiException('INSUFFICIENT_BALANCE', 'Saldo rekening tidak mencukupi');
  }

  @Get('crash')
  crash(): never {
    throw new Error('connection to db-internal:5432 failed: password=secret');
  }
}

const baseConfig: AppConfig = {
  nodeEnv: 'test',
  port: 0,
  databaseUrl: 'postgresql://unused',
  webOrigin: 'http://localhost:3000',
  csrfSecret: 'x'.repeat(32),
  trustProxy: false,
};

let app: NestExpressApplication | undefined;

async function start(config: AppConfig = baseConfig): Promise<string> {
  const moduleRef = await Test.createTestingModule({ controllers: [ThingsController] }).compile();
  app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app, config);
  await app.listen(0, '127.0.0.1');
  return `${await app.getUrl()}/api/v1`;
}

afterEach(async () => {
  await app?.close();
  app = undefined;
});

function postJson(url: string, body: string): Promise<Response> {
  return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
}

async function expectProblem(response: Response, expected: Record<string, unknown>): Promise<void> {
  expect(response.headers.get('content-type')).toMatch(/^application\/problem\+json/);
  const body: unknown = await response.json();
  expect(body).toEqual({ type: 'about:blank', ...expected });
  expect(response.status).toBe(expected.status);
}

describe('RFC 9457 Problem Details (DEC-018, DEC-027)', () => {
  it('route yang tidak ada → 404 NOT_FOUND', async () => {
    const base = await start();
    await expectProblem(await fetch(`${base}/does-not-exist`), {
      title: 'Not Found',
      status: 404,
      code: 'NOT_FOUND',
      detail: 'Resource not found',
    });
  });

  it('ApiException memakai status dan title dari katalog', async () => {
    const base = await start();
    await expectProblem(await fetch(`${base}/things/insufficient`), {
      title: 'Insufficient Balance',
      status: 422,
      code: 'INSUFFICIENT_BALANCE',
      detail: 'Saldo rekening tidak mencukupi',
    });
  });

  it('error tak terduga → 500 INTERNAL_ERROR tanpa membocorkan detail internal', async () => {
    const base = await start();
    const response = await fetch(`${base}/things/crash`);
    const text = await response.clone().text();
    expect(text).not.toContain('secret');
    expect(text).not.toContain('db-internal');
    await expectProblem(response, {
      title: 'Internal Server Error',
      status: 500,
      code: 'INTERNAL_ERROR',
      detail: 'An unexpected error occurred',
    });
  });

  it('JSON rusak → 400 VALIDATION_ERROR', async () => {
    const base = await start();
    await expectProblem(await postJson(`${base}/things`, '{"name": '), {
      title: 'Validation Error',
      status: 400,
      code: 'VALIDATION_ERROR',
      detail: 'Request is malformed',
    });
  });
});

describe('validasi DTO', () => {
  it('mengembalikan errors per field request', async () => {
    const base = await start();
    const response = await postJson(`${base}/things`, JSON.stringify({ name: 5, quantity: 0 }));
    expect(response.status).toBe(400);
    const body = (await response.json()) as { code: string; errors: Record<string, string[]> };
    expect(body.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(body.errors).sort()).toEqual(['name', 'quantity']);
    expect(body.errors.quantity).toEqual(['quantity must not be less than 1']);
  });

  it('menolak field yang tidak didefinisikan DTO, misalnya userId', async () => {
    const base = await start();
    const response = await postJson(
      `${base}/things`,
      JSON.stringify({ name: 'Kopi', quantity: 1, userId: 'someone-else' }),
    );
    expect(response.status).toBe(400);
    const body = (await response.json()) as { errors: Record<string, string[]> };
    expect(body.errors).toEqual({ userId: ['property userId should not exist'] });
  });

  it('meneruskan body yang valid ke controller', async () => {
    const base = await start();
    const response = await postJson(
      `${base}/things`,
      JSON.stringify({ name: 'Kopi', quantity: 2 }),
    );
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ data: { name: 'Kopi', quantity: 2 } });
  });
});

describe('OpenAPI', () => {
  it('disajikan di luar produksi', async () => {
    const base = await start();
    const response = await fetch(`${base}/docs/openapi.json`);
    expect(response.status).toBe(200);
    const document = (await response.json()) as { info: { title: string }; paths: object };
    expect(document.info.title).toBe('FINORA API');
    expect(document.paths).toHaveProperty('/api/v1/things');
  });

  it('tidak disajikan di produksi', async () => {
    const base = await start({ ...baseConfig, nodeEnv: 'production' });
    expect((await fetch(`${base}/docs/openapi.json`)).status).toBe(404);
    expect((await fetch(`${base}/docs`)).status).toBe(404);
  });
});

describe('header', () => {
  it('tidak mengirim X-Powered-By', async () => {
    const base = await start();
    const response = await fetch(`${base}/things/insufficient`);
    expect(response.headers.get('x-powered-by')).toBeNull();
  });
});
