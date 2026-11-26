import 'server-only';
import type { DataSource, EntityManager } from 'typeorm';

/**
 * Fixed-window limiter stored in PostgreSQL: survives restarts and is shared by every
 * app server. One atomic upsert per hit. Used for sign-in and token refresh.
 */
export async function dbRateLimit(
  db: DataSource | EntityManager,
  key: string,
  limit: number,
  windowMs: number,
): Promise<{ allowed: boolean; retryAfterMs: number }> {
  const [row] = (await db.query(
    `INSERT INTO rate_limits (key, count, "resetAt")
     VALUES ($1, 1, now() + ($2 || ' milliseconds')::interval)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN rate_limits."resetAt" <= now() THEN 1 ELSE rate_limits.count + 1 END,
       "resetAt" = CASE WHEN rate_limits."resetAt" <= now()
                        THEN now() + ($2 || ' milliseconds')::interval ELSE rate_limits."resetAt" END
     RETURNING count, (EXTRACT(EPOCH FROM ("resetAt" - now())) * 1000)::bigint AS "retryAfterMs"`,
    [key.slice(0, 200), String(windowMs)],
  )) as { count: number; retryAfterMs: string }[];
  // Now and then, drop windows that have ended.
  if (Math.random() < 0.01)
    await db.query(`DELETE FROM rate_limits WHERE "resetAt" < now() - interval '1 hour'`);
  const allowed = row!.count <= limit;
  return { allowed, retryAfterMs: allowed ? 0 : Math.max(0, Number(row!.retryAfterMs)) };
}

export async function dbRateLimitReset(db: DataSource | EntityManager, key: string) {
  await db.query(`DELETE FROM rate_limits WHERE key = $1`, [key]);
}

/** Limits (agreed defaults). */
export const LIMITS = {
  /** Sign-in attempts per IP. */
  loginPerIp: { limit: 10, windowMs: 15 * 60_000 },
  /** Sign-in attempts per username/email, from any IP. */
  loginPerAccount: { limit: 20, windowMs: 60 * 60_000 },
  /** Token refreshes per IP. */
  refreshPerIp: { limit: 60, windowMs: 60_000 },
} as const;
