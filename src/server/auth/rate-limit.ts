/**
 * Small fixed-window limiter kept in memory. Fine for a single app instance;
 * account lockout (stored in the DB) is the durable layer.
 */
interface Bucket {
  count: number;
  resetAt: number;
}

export class RateLimiter {
  private buckets = new Map<string, Bucket>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** Records a hit. Returns whether it is allowed and how long to wait if not. */
  hit(key: string): { allowed: boolean; retryAfterMs: number } {
    const t = this.now();
    this.sweep(t);
    let b = this.buckets.get(key);
    if (!b || b.resetAt <= t) {
      b = { count: 0, resetAt: t + this.windowMs };
      this.buckets.set(key, b);
    }
    b.count += 1;
    if (b.count > this.limit) return { allowed: false, retryAfterMs: b.resetAt - t };
    return { allowed: true, retryAfterMs: 0 };
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }

  private sweep(t: number): void {
    if (this.buckets.size < 1000) return;
    for (const [k, b] of this.buckets) if (b.resetAt <= t) this.buckets.delete(k);
  }
}

type LimiterGlobal = { __nextconLimiters?: { api: RateLimiter; actions: RateLimiter } };
const g = globalThis as unknown as LimiterGlobal;

/**
 * General per-IP limits, kept in memory (fast; per app server). Sign-in and token refresh
 * have stricter limits stored in the database (see db-rate-limit.ts).
 */
export const limiters = (g.__nextconLimiters ??= {
  /** /api/* requests per IP per minute. */
  api: new RateLimiter(300, 60_000),
  /** Server actions (form saves, table loads) per IP per minute. */
  actions: new RateLimiter(300, 60_000),
});

/** Account lockout policy (stored on the user row). */
export const LOCKOUT = { maxFailures: 5, minutes: 15 } as const;
