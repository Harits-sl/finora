import { defineConfig } from 'vitest/config';

// Transformer bawaan Vitest (Oxc) membaca experimentalDecorators dan emitDecoratorMetadata dari
// tsconfig.json, sehingga decorator NestJS berfungsi tanpa plugin tambahan (DEC-036, amandemen).
export default defineConfig({
  test: {
    environment: 'node',
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/*.spec.ts', 'test/tooling/**/*.spec.ts', 'test/http/**/*.spec.ts'],
        },
      },
      {
        // Integration test memakai PostgreSQL 18 database finora_test (DEC-036).
        extends: true,
        test: {
          name: 'integration',
          include: ['test/integration/**/*.spec.ts'],
          globalSetup: ['test/integration/global-setup.ts'],
          fileParallelism: false,
        },
      },
    ],
  },
});
