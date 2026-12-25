import { defineConfig } from 'vitest/config';

// Transformer bawaan Vitest (Oxc) membaca experimentalDecorators dan emitDecoratorMetadata dari
// tsconfig.json, sehingga decorator NestJS berfungsi tanpa plugin tambahan (DEC-036, amandemen).
export default defineConfig({
  test: {
    include: ['src/**/*.spec.ts', 'test/**/*.spec.ts'],
    environment: 'node',
  },
});
