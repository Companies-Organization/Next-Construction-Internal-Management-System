import 'server-only';
import { z } from 'zod';
import { taintSecret } from '@/server/security/taint';

const S3_KEYS = ['S3_REGION', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'] as const;
const CLOUDINARY_KEYS = [
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
] as const;
const optional = z
  .string()
  .trim()
  .optional()
  .transform((v) => v || undefined);

export const envSchema = z
  .object({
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
    /** Where uploaded files live: `local` (STORAGE_DIR), `s3` (AWS S3) or `cloudinary`. */
    STORAGE_DRIVER: z.enum(['local', 's3', 'cloudinary']).default('local'),
    /** Local folder for uploaded files (development / single-server). */
    STORAGE_DIR: z.string().min(1).default('./storage'),
    /** AWS region of the bucket, e.g. ap-south-1 (Mumbai, nearest to Sri Lanka). */
    S3_REGION: optional.pipe(
      z
        .string()
        .regex(/^[a-z]{2}(-[a-z]+)+-\d$/, 'Use an AWS region like ap-south-1')
        .optional(),
    ),
    /** Bucket name: 3–63 lower-case letters, digits and hyphens (no dots: they break HTTPS). */
    S3_BUCKET: optional.pipe(
      z
        .string()
        .regex(
          /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/,
          'Use 3–63 lower-case letters, digits or hyphens',
        )
        .optional(),
    ),
    /** Access key of an IAM user that may only read, write and delete in this bucket. */
    S3_ACCESS_KEY_ID: optional,
    S3_SECRET_ACCESS_KEY: optional,
    CLOUDINARY_CLOUD_NAME: optional.pipe(
      z
        .string()
        .regex(/^[A-Za-z0-9_-]+$/, 'Use the cloud name shown in the Cloudinary console')
        .optional(),
    ),
    CLOUDINARY_API_KEY: optional,
    CLOUDINARY_API_SECRET: optional,
  })
  .superRefine((v, ctx) => {
    const needed =
      v.STORAGE_DRIVER === 's3'
        ? S3_KEYS
        : v.STORAGE_DRIVER === 'cloudinary'
          ? CLOUDINARY_KEYS
          : [];
    for (const key of needed)
      if (!v[key])
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: `Needed when STORAGE_DRIVER=${v.STORAGE_DRIVER}`,
        });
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
  if (cached.S3_SECRET_ACCESS_KEY)
    taintSecret(
      'The S3 secret key must never be sent to the client.',
      cached,
      cached.S3_SECRET_ACCESS_KEY,
    );
  if (cached.CLOUDINARY_API_SECRET)
    taintSecret(
      'The Cloudinary API secret must never be sent to the client.',
      cached,
      cached.CLOUDINARY_API_SECRET,
    );
  return cached;
}

export const isProduction = (): boolean => env().NODE_ENV === 'production';
