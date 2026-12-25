import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { InvalidConfigError, loadConfig } from './common/config/app-config.js';
import { configureApp } from './common/http/configure-app.js';

async function bootstrap(): Promise<void> {
  // Konfigurasi divalidasi sebelum apa pun dijalankan; gagal start bila tidak valid (IB-30).
  const config = loadConfig(process.env);
  const app = await NestFactory.create<NestExpressApplication>(AppModule.register(config));
  configureApp(app, config);
  app.enableShutdownHooks();
  await app.listen(config.port);
}

bootstrap().catch((error: unknown) => {
  console.error(error instanceof InvalidConfigError ? error.message : error);
  process.exit(1);
});
