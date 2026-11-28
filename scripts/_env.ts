/**
 * Loads the env file(s) for the current environment into process.env (values already set win).
 *
 *   development (default): .env.development.local, .env.development, .env
 *   test (NODE_ENV=test):  .env.test only, so a test run can never fall back to the dev database
 *   production:            .env.production only (on the server, Docker passes the variables in)
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { config } from 'dotenv';

export type AppEnvironment = 'development' | 'test' | 'production';

export function currentEnvironment(): AppEnvironment {
  const e = process.env.NODE_ENV;
  return e === 'test' || e === 'production' ? e : 'development';
}

export function envFilesFor(mode: AppEnvironment): string[] {
  if (mode === 'test') return ['.env.test'];
  if (mode === 'production') return ['.env.production'];
  return ['.env.development.local', '.env.development', '.env'];
}

export function loadEnvFiles(dir = process.cwd()): AppEnvironment {
  const mode = currentEnvironment();
  for (const f of envFilesFor(mode)) {
    const p = path.join(dir, f);
    if (existsSync(p)) config({ path: p, quiet: true });
  }
  return mode;
}
