import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    // `server-only` throws outside the React server build; tests run plain Node.
    alias: {
      'server-only': path.resolve(import.meta.dirname, 'node_modules/server-only/empty.js'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Integration tests need the test database: npm run test:int (vitest.integration.mts).
    exclude: ['src/**/*.int.test.ts', 'node_modules/**'],
    env: {
      JWT_SECRET: 'test-secret-that-is-at-least-32-characters-long',
      DATABASE_URL: 'postgres://test:test@localhost:5432/test',
      APP_URL: 'http://localhost:3000',
    },
  },
});
