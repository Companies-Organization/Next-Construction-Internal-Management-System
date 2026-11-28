import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openTestDb } from '@/test/db';
import { dbRateLimit, dbRateLimitReset } from './db-rate-limit';

let ds: DataSource;
beforeAll(async () => {
  ds = await openTestDb();
});
afterAll(async () => {
  await ds.query(`DELETE FROM rate_limits WHERE key LIKE 'int-test:%'`);
  await ds.destroy();
});

describe('dbRateLimit (PostgreSQL)', () => {
  it('allows up to the limit, then blocks with a wait time', async () => {
    const key = `int-test:${randomUUID()}`;
    for (let i = 0; i < 3; i++) {
      expect((await dbRateLimit(ds, key, 3, 60_000)).allowed).toBe(true);
    }
    const blocked = await dbRateLimit(ds, key, 3, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBeGreaterThan(0);
    expect(blocked.retryAfterMs).toBeLessThanOrEqual(60_000);
  });

  it('starts a new window once the old one has ended', async () => {
    const key = `int-test:${randomUUID()}`;
    expect((await dbRateLimit(ds, key, 1, 50)).allowed).toBe(true);
    expect((await dbRateLimit(ds, key, 1, 50)).allowed).toBe(false);
    await new Promise((r) => setTimeout(r, 80));
    expect((await dbRateLimit(ds, key, 1, 50)).allowed).toBe(true);
  });

  it('counts parallel hits exactly (one atomic upsert each)', async () => {
    const key = `int-test:${randomUUID()}`;
    const results = await Promise.all(
      Array.from({ length: 10 }, () => dbRateLimit(ds, key, 5, 60_000)),
    );
    expect(results.filter((r) => r.allowed)).toHaveLength(5);
  });

  it('reset clears the count', async () => {
    const key = `int-test:${randomUUID()}`;
    await dbRateLimit(ds, key, 1, 60_000);
    await dbRateLimitReset(ds, key);
    expect((await dbRateLimit(ds, key, 1, 60_000)).allowed).toBe(true);
  });
});

describe('test database', () => {
  it('has every migration applied', async () => {
    const { migrations } = await import('@/server/migrations');
    const [{ n }] = (await ds.query(`SELECT count(*)::int AS n FROM typeorm_migrations`)) as [
      { n: number },
    ];
    expect(n).toBe(migrations.length);
  });
});
