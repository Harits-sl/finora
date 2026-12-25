import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import type { AppConfig } from '../config/app-config.js';
import { ProblemDetailsFilter } from '../errors/problem-details.filter.js';
import { toValidationException } from '../errors/validation-errors.js';

export const API_PREFIX = 'api/v1';
export const DOCS_PATH = `${API_PREFIX}/docs`;

/**
 * Setup HTTP yang dipakai `main.ts` dan test, agar test memakai konfigurasi yang sama persis.
 */
export function configureApp(app: NestExpressApplication, config: AppConfig): void {
  app.setGlobalPrefix(API_PREFIX);
  // Hanya mempercayai header IP dari reverse proxy yang dikonfigurasi (IB-15).
  app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');
  // Membaca cookie session (IB-03) dan CSRF (IB-07). Cookie tidak ditandatangani: token session
  // sendiri sudah acak 32 byte dan hanya dicocokkan lewat hash-nya.
  app.use(cookieParser());

  app.useGlobalPipes(
    new ValidationPipe({
      // Field yang tidak didefinisikan DTO ditolak, bukan dibuang diam-diam (api-endpoints.md).
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: toValidationException,
    }),
  );
  app.useGlobalFilters(new ProblemDetailsFilter());

  // OpenAPI hanya disajikan di luar produksi (keputusan pengguna, 25 Desember 2026).
  if (config.nodeEnv !== 'production') {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('FINORA API').setVersion('1').build(),
    );
    SwaggerModule.setup(DOCS_PATH, app, document, {
      jsonDocumentUrl: `${DOCS_PATH}/openapi.json`,
      yamlDocumentUrl: undefined,
    });
  }
}
