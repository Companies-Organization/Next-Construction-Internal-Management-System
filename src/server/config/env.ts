import 'server-only';
import { z } from 'zod';
import { taintSecret } from '@/server/security/taint';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_URL: z.url(),
  DATABASE_URL: z.string().min(1),
  /** RSA private key that signs access tokens (base64 PEM; `npm run keys:generate`). */
  JWT_PRIVATE_KEY: z
    .string('Missing: run "npm run keys:generate" (or -- --print on a server)')
    .min(100, 'Run "npm run keys:generate" to create JWT_PRIVATE_KEY'),
  JWT_PUBLIC_KEY: z
    .string('Missing: run "npm run keys:generate" (or -- --print on a server)')
    .min(100, 'Run "npm run keys:generate" to create JWT_PUBLIC_KEY'),
  /** Names the key pair (JWT "kid"), so keys can be rotated. */
  JWT_KEY_ID: z.string().min(1).max(64).default('k1'),
  ACCESS_TOKEN_MINUTES: z.coerce.number().int().min(1).max(60).default(15),
  /** A refresh token lasts this long after it was last used… */
  REFRESH_TOKEN_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  /** …but a sign-in never lasts longer than this. */
  SESSION_MAX_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  /** Other sites allowed to call /api from a browser (comma-separated origins). Empty = none. */
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((v) =>
      v
        .split(',')
        .map((o) => o.trim().replace(/\/$/, ''))
        .filter(Boolean),
    )
    .pipe(z.array(z.url())),
  /** Local folder for uploaded files (development / single-server). */
  STORAGE_DIR: z.string().min(1).default('./storage'),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

/** Validated environment. Throws a readable error on first access if misconfigured. */
export function env(): Env {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  cached = parsed.data;
  // Never let these reach the browser, whatever a component does with them.
  taintSecret(
    'The JWT private key must never be sent to the client.',
    cached,
    cached.JWT_PRIVATE_KEY,
  );
  taintSecret('The database URL must never be sent to the client.', cached, cached.DATABASE_URL);
  return cached;
}

export const isProduction = (): boolean => env().NODE_ENV === 'production';
