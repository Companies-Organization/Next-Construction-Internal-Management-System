/**
 * Staff sign in at /login, clients at /portal/login (owner, 2026-11-29). The right password on
 * the wrong page is refused before any session exists. Test database only.
 */
import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { t } from '@/lib/strings/en';
import { hashPassword } from '@/server/auth/password';
import { tokenSettings } from '@/server/auth/session';
import { User } from '@/server/entities';
import { openTestDb } from '@/test/db';
import { dropFixture, makeFixture, type PortalFixture } from '@/test/portal-fixture';
import { signIn, signInError } from './auth.service';

const password = `Zz-${randomUUID()}`;
const client = () => ({ ip: `int-aud-${randomUUID().slice(0, 12)}`, userAgent: 'int-test' });

let ds: DataSource;
let f: PortalFixture;
let staff: User;
let customer: User;
const made: string[] = [];

async function newUser(role: User['role'], clientId: string | null): Promise<User> {
  const { id } = await ds.getRepository(User).save({
    username: `int.aud.${randomUUID().slice(0, 8)}`,
    email: null,
    fullName: 'Int Audience',
    passwordHash: await hashPassword(password),
    role,
    clientId,
  });
  made.push(id);
  return ds.getRepository(User).findOneByOrFail({ id });
}

const sessions = async (u: User) =>
  (
    (await ds.query(`SELECT count(*)::int AS n FROM refresh_tokens WHERE "userId" = $1`, [
      u.id,
    ])) as [{ n: number }]
  )[0].n;

const lastLog = async (u: User) =>
  (
    (await ds.query(
      `SELECT action, "newValue" FROM audit_logs WHERE "entityId" = $1 ORDER BY "createdAt" DESC LIMIT 1`,
      [u.id],
    )) as { action: string; newValue: { reason?: string } }[]
  )[0];

beforeAll(async () => {
  ds = await openTestDb();
  f = await makeFixture(ds);
  staff = await newUser('ACCOUNTANT', null);
  customer = await newUser('CLIENT', f.clientA);
});
afterAll(async () => {
  await ds.query(`DELETE FROM refresh_tokens WHERE "userId" = ANY($1)`, [made]);
  await ds.query(`DELETE FROM audit_logs WHERE "entityId" = ANY($1)`, [made]);
  await ds.query(`DELETE FROM users WHERE id = ANY($1)`, [made]);
  await dropFixture(ds, f);
  await ds.destroy();
});

describe('signIn with an audience', () => {
  it('signs staff in on the staff page and clients on the client page', async () => {
    const s = await signIn(ds, staff.username, password, client(), tokenSettings(), 'staff');
    const c = await signIn(ds, customer.username, password, client(), tokenSettings(), 'client');
    expect(s.ok).toBe(true);
    expect(c.ok).toBe(true);
  });

  it('refuses the right password on the wrong page, with no session, and logs it', async () => {
    const before = { staff: await sessions(staff), customer: await sessions(customer) };

    const onStaffPage = await signIn(
      ds,
      customer.username,
      password,
      client(),
      tokenSettings(),
      'staff',
    );
    expect(onStaffPage).toEqual({ ok: false, reason: 'wrong_portal', audience: 'staff' });
    expect(await sessions(customer)).toBe(before.customer);
    expect(await lastLog(customer)).toMatchObject({
      action: 'LOGIN_FAILED',
      newValue: { reason: 'wrong_portal' },
    });

    const onClientPage = await signIn(
      ds,
      staff.username,
      password,
      client(),
      tokenSettings(),
      'client',
    );
    expect(onClientPage).toEqual({ ok: false, reason: 'wrong_portal', audience: 'client' });
    expect(await sessions(staff)).toBe(before.staff);
  });

  it('says which page to use, and never tells a wrong password apart', async () => {
    expect(signInError({ ok: false, reason: 'wrong_portal', audience: 'staff' })).toEqual({
      status: 403,
      message: t.auth.wrongPortalOnStaff,
    });
    expect(signInError({ ok: false, reason: 'wrong_portal', audience: 'client' })).toEqual({
      status: 403,
      message: t.auth.wrongPortalOnClient,
    });
    // A wrong password on the wrong page is just a wrong password.
    expect(
      await signIn(ds, customer.username, 'not-the-password', client(), tokenSettings(), 'staff'),
    ).toEqual({ ok: false, reason: 'invalid' });
  });

  it('lets the API (no audience) sign in any role', async () => {
    expect((await signIn(ds, customer.username, password, client(), tokenSettings())).ok).toBe(
      true,
    );
    expect((await signIn(ds, staff.username, password, client(), tokenSettings())).ok).toBe(true);
  });
});
