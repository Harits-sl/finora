import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api/v1');
  // Validasi konfigurasi saat startup (DEC-047 IB-30) ditambahkan bersama modul config.
  await app.listen(Number(process.env.PORT ?? 4000));
}

void bootstrap();
