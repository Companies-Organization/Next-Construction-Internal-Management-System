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

type LimiterGlobal = { __nextconLoginLimiter?: RateLimiter };
const g = globalThis as unknown as LimiterGlobal;

/** 10 login attempts per IP per 15 minutes. */
export const loginIpLimiter: RateLimiter = (g.__nextconLoginLimiter ??= new RateLimiter(
  10,
  15 * 60 * 1000,
));

/** Account lockout policy (stored on the user row). */
export const LOCKOUT = { maxFailures: 5, minutes: 15 } as const;
