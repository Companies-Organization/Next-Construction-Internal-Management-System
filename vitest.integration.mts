/**
 * Integration tests: real PostgreSQL (the test environment), files named *.int.test.ts.
 *   npm run test:db:up && npm run test:int
 * Settings come only from .env.test; JWT keys are made fresh for each run.
 */
import { generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'dotenv';
import { defineConfig } from 'vitest/config';

const root = import.meta.dirname;
const fileEnv = parse(readFileSync(path.join(root, '.env.test')));
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const b64 = (pem: string) => Buffer.from(pem).toString('base64');

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: {
      'server-only': path.resolve(root, 'node_modules/server-only/empty.js'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.int.test.ts'],
    globalSetup: ['src/test/integration-setup.ts'],
    // One shared database: run files one after another.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
    env: {
      ...fileEnv,
      NODE_ENV: 'test',
      JWT_PRIVATE_KEY: b64(privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()),
      JWT_PUBLIC_KEY: b64(publicKey.export({ type: 'spki', format: 'pem' }).toString()),
      JWT_KEY_ID: 'test',
    },
  },
});
