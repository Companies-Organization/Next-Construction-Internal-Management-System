/**
 * Renewing an expired session, for page views (GET) and form submits (POST), against the
 * test database. Only Next's cookie jar is replaced.
 */
import { randomBytes } from 'node:crypto';
import { NextRequest } from 'next/server';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { hashPassword } from '@/server/auth/password';
import { tokenSettings } from '@/server/auth/session';
import { User } from '@/server/entities';
import { signIn } from '@/server/services/auth.service';
import { openTestDb } from '@/test/db';
import { GET, POST } from './route';

const jar = vi.hoisted(() => ({ values: new Map<string, string>() }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) =>
      jar.values.has(name) ? { name, value: jar.values.get(name)! } : undefined,
    set: (name: string, value: string) => void jar.values.set(name, value),
    delete: (c: string | { name: string }) =>
      void jar.values.delete(typeof c === 'string' ? c : c.name),
  }),
  headers: async () => new Headers({ 'user-agent': 'int-test' }),
}));

const APP = 'http://localhost:3000';
const username = `int.${randomBytes(4).toString('hex')}`;
const password = randomBytes(18).toString('base64url');
let ds: DataSource;
let userId: string;
let refreshToken: string;

const request = (method: 'GET' | 'POST', next: string, origin = APP) =>
  new NextRequest(`${APP}/api/auth/session-refresh?next=${encodeURIComponent(next)}`, {
    method,
    headers: { origin },
  });
const submit = (next: string, origin?: string) => POST(request('POST', next, origin), undefined);

beforeAll(async () => {
  ds = await openTestDb();
  userId = (
    await ds.getRepository(User).save({
      username,
      email: null,
      fullName: 'Int Test',
      passwordHash: await hashPassword(password),
      role: 'ADMIN',
    })
  ).id;
});

/** A fresh sign-in whose access cookie has expired: only the refresh cookie is left. */
beforeEach(async () => {
  const out = await signIn(
    ds,
    username,
    password,
    { ip: `int-test-${randomBytes(6).toString('hex')}`, userAgent: 'int-test' },
    tokenSettings(),
  );
  if (!out.ok) throw new Error('test sign-in failed');
  refreshToken = out.pair.refreshToken;
  jar.values.clear();
  jar.values.set('nc_rt', refreshToken);
});

afterAll(async () => {
  await ds.query(`DELETE FROM refresh_tokens WHERE "userId" = $1`, [userId]);
  await ds.query(`DELETE FROM audit_logs WHERE "userId" = $1 OR "entityId" = $2`, [userId, userId]);
  await ds.query(
    `DELETE FROM rate_limits WHERE key LIKE '%int-test%' OR key LIKE 'refresh:ip:%' OR key LIKE $1`,
    [`%${username}%`],
  );
  await ds.query(`DELETE FROM users WHERE id = $1`, [userId]);
  await ds.destroy();
});

describe('POST /api/auth/session-refresh (a form submit with an expired token)', () => {
  it('renews the session and sends the submit back with a 307', async () => {
    const res = await submit('/payroll/new');

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(`${APP}/payroll/new`);
    expect(jar.values.get('nc_at')).toBeTruthy();
    expect(jar.values.get('nc_rt')).not.toBe(refreshToken);
  });

  it('marks an ended sign-in so the action can say so, without a loop', async () => {
    jar.values.set('nc_rt', 'not-a-real-token');
    const res = await submit('/sites?tab=costs');

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(`${APP}/sites?tab=costs&session=ended`);
    expect(jar.values.has('nc_at')).toBe(false);
  });

  it('refuses another website and leaves the session untouched', async () => {
    const res = await submit('/payroll', 'https://evil.example');

    expect(res.status).toBe(403);
    expect(jar.values.get('nc_rt')).toBe(refreshToken);
    expect(jar.values.has('nc_at')).toBe(false);
  });

  it('never sends the submit to another website', async () => {
    const res = await submit('//evil.example/x');

    expect(res.headers.get('location')).toBe(`${APP}/dashboard`);
  });
});

describe('GET /api/auth/session-refresh (a page view with an expired token)', () => {
  it('renews the session and returns to the page', async () => {
    const res = await GET(request('GET', '/payroll'));

    expect(res.headers.get('location')).toBe(`${APP}/payroll`);
    expect(jar.values.get('nc_at')).toBeTruthy();
  });

  it('goes to sign-in when the session has ended', async () => {
    jar.values.set('nc_rt', 'not-a-real-token');
    const res = await GET(request('GET', '/payroll'));

    expect(res.headers.get('location')).toBe(`${APP}/login?next=%2Fpayroll`);
  });
});
