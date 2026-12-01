/**
 * The site audit PDF route with real sessions: admin only, 404 for anything that is not a live
 * site, 400 for a bad period, and a real PDF for the admin (test database only).
 */
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { colomboToday } from '@/lib/site-plan';
import { paymentSchema } from '@/lib/validation/site';
import type { SessionUser } from '@/server/auth/session';
import { recordPayment, deleteSite } from '@/server/services/site.service';
import * as costsModule from '@/server/services/site-costs.service';
import { t } from '@/lib/strings/en';
import { openTestDb } from '@/test/db';
import { dropFixture, makeFixture, type PortalFixture } from '@/test/portal-fixture';

const session = vi.hoisted(() => ({ current: null as SessionUser | null }));
vi.mock('@/server/auth/session', () => ({
  getSession: async () => session.current,
  getClientIp: async () => '127.0.0.1',
}));
vi.mock('@/server/db/data-source', () => ({ getDataSource: async () => ds }));
vi.mock('@/server/storage/storage', () => ({
  storage: () => ({
    get: async () => Buffer.alloc(0),
    put: async () => undefined,
    remove: async () => undefined,
  }),
}));

let ds: DataSource;
let f: PortalFixture;
const { GET } = await import('./route');

const user = (role: SessionUser['role']): SessionUser => ({
  id: f.admin.id,
  username: 'u',
  fullName: 'Route Admin',
  email: null,
  role,
  mustChangePassword: false,
  sessionId: randomUUID(),
  clientId: role === 'CLIENT' ? f.clientA : null,
});

const get = (id: string, query = '') =>
  GET(new NextRequest(`http://localhost:3000/api/sites/${id}/audit-pdf${query}`), {
    params: Promise.resolve({ id }),
  });

beforeAll(async () => {
  ds = await openTestDb();
  f = await makeFixture(ds);
  await recordPayment(
    ds,
    paymentSchema.parse({
      siteId: f.siteA1,
      target: '',
      paymentDate: '2026-11-01',
      amount: '1000',
      method: 'CASH',
    }),
    f.admin,
  );
});
afterAll(async () => {
  await ds.query(`DELETE FROM audit_logs WHERE "userId" = $1`, [f.admin.id]);
  await dropFixture(ds, f);
  await ds.destroy();
});
beforeEach(() => {
  session.current = null;
});

describe('GET /api/sites/[id]/audit-pdf', () => {
  it('is 401 without a session and 403 for every role but ADMIN', async () => {
    expect((await get(f.siteA1)).status).toBe(401);
    for (const role of ['MANAGER', 'ACCOUNTANT', 'SITE_SUPERVISOR', 'CLIENT'] as const) {
      session.current = user(role);
      expect((await get(f.siteA1)).status, role).toBe(403);
    }
  });

  it('is 404 for a bad id, an unknown site and a deleted site', async () => {
    session.current = user('ADMIN');
    expect((await get('not-a-uuid')).status).toBe(404);
    expect((await get(randomUUID())).status).toBe(404);
    await deleteSite(ds, f.siteB, f.admin);
    expect((await get(f.siteB)).status).toBe(404);
  });

  it('is 400 for one date only, from after to, a bad date and a future end', async () => {
    session.current = user('ADMIN');
    for (const q of [
      '?from=2026-11-01',
      '?to=2026-11-01',
      '?from=2026-11-05&to=2026-11-01',
      '?from=abc&to=2026-11-01',
      '?from=2026-11-01&to=2999-01-01',
    ]) {
      const res = await get(f.siteA1, q);
      expect(res.status, q).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBeTruthy();
    }
  });

  it('gives the admin a PDF named after the site and the period, never cached', async () => {
    session.current = user('ADMIN');
    const [{ siteNo }] = (await ds.query(`SELECT "siteNo" FROM sites WHERE id = $1`, [
      f.siteA1,
    ])) as [{ siteNo: string }];
    const whole = await get(f.siteA1);
    expect(whole.status).toBe(200);
    expect(whole.headers.get('content-type')).toBe('application/pdf');
    expect(whole.headers.get('content-disposition')).toBe(
      `attachment; filename="${siteNo}-audit-all-${colomboToday()}.pdf"`,
    );
    expect(whole.headers.get('cache-control')).toBe('no-store');
    expect(whole.headers.get('x-content-type-options')).toBe('nosniff');
    const bytes = Buffer.from(await whole.arrayBuffer());
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    expect(bytes.length).toBeGreaterThan(1000);

    const ranged = await get(f.siteA1, '?from=2026-11-01&to=2026-11-30');
    expect(ranged.status).toBe(200);
    expect(ranged.headers.get('content-disposition')).toBe(
      `attachment; filename="${siteNo}-audit-2026-11-01_2026-11-30.pdf"`,
    );
  });

  it('is 400 with the mismatch message when the audit does not match the site', async () => {
    session.current = user('ADMIN');
    const real = costsModule.siteCosts;
    const spy = vi.spyOn(costsModule, 'siteCosts').mockImplementation(async (...args) => {
      const map = await real(...args);
      for (const [id, c] of map) map.set(id, { ...c, received: '999999.00' });
      return map;
    });
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const res = await get(f.siteA1);
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBe(t.siteAudit.errors.mismatch);
    } finally {
      spy.mockRestore();
      quiet.mockRestore();
    }
  });
});
