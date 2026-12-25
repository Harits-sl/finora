import 'reflect-metadata';
import { Controller, Get, Injectable, Module, Param, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Verifikasi DEC-036: transformer Vitest harus mendukung decorator dan emitDecoratorMetadata NestJS.
// Constructor injection tanpa @Inject() hanya berhasil bila metadata tipe parameter di-emit.

@Injectable()
class GreetingService {
  greet(name: string): string {
    return `halo ${name}`;
  }
}

@Controller('greetings')
class GreetingController {
  constructor(private readonly greetingService: GreetingService) {}

  @Get(':name')
  greet(@Param('name') name: string): { message: string } {
    return { message: this.greetingService.greet(name) };
  }
}

@Module({ controllers: [GreetingController], providers: [GreetingService] })
class GreetingModule {}

describe('Vitest dengan decorator NestJS', () => {
  let app: INestApplication;
  let baseUrl: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [GreetingModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.setGlobalPrefix('api/v1');
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
  });

  afterAll(async () => {
    await app.close();
  });

  it('meng-emit metadata tipe parameter constructor', () => {
    const paramTypes: unknown = Reflect.getMetadata('design:paramtypes', GreetingController);
    expect(paramTypes).toEqual([GreetingService]);
  });

  it('menyuntikkan dependency lewat constructor', () => {
    const controller = app.get(GreetingController);
    expect(controller.greet('finora')).toEqual({ message: 'halo finora' });
  });

  it('melayani request HTTP lewat route decorator dan global prefix', async () => {
    const response = await fetch(`${baseUrl}/api/v1/greetings/finora`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ message: 'halo finora' });
  });
});
