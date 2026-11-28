/**
 * There is always at least one active Admin, also when two Admins act at the same moment
 * (test database only).
 */
import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Role } from '@/lib/auth/roles';
import { createUserSchema, updateUserSchema } from '@/lib/validation/user';
import { openTestDb } from '@/test/db';
import type { Actor } from './types';
import { createUser, setUserActive, updateUser } from './user.service';

const REFUSED = 'There must always be at least one active Admin.';
const ROUNDS = 10;
const tag = randomUUID().slice(0, 8);
const boot: Actor = { id: randomUUID(), fullName: 'Int Test', role: 'ADMIN' };

interface TestUser {
  actor: Actor;
  username: string;
}

let ds: DataSource;
let a: TestUser;
let b: TestUser;
let staff: TestUser;
/** Admins other tests left behind: off while these run, so only `a` and `b` count. */
let switchedOff: string[] = [];

async function newUser(name: string, role: Role): Promise<TestUser> {
  const username = `int.${name}.${tag}`;
  const password = `Zz-${randomUUID()}`;
  const fullName = `Int ${name}`;
  const { id } = await createUser(
    ds,
    createUserSchema.parse({
      username,
      email: '',
      fullName,
      role,
      password,
      confirmPassword: password,
    }),
    boot,
  );
  return { actor: { id, fullName, role }, username };
}

const change = (target: TestUser, by: TestUser, role: Role, fullName = target.actor.fullName) =>
  updateUser(
    ds,
    updateUserSchema.parse({
      id: target.actor.id,
      username: target.username,
      email: '',
      fullName,
      role,
    }),
    by.actor,
  );
const disable = (target: TestUser, by: TestUser) =>
  setUserActive(ds, target.actor.id, false, by.actor);
const demote = (target: TestUser, by: TestUser) => change(target, by, 'MANAGER');

const activeAdmins = async () =>
  (
    (await ds.query(
      `SELECT count(*)::int AS n FROM users
        WHERE "deletedAt" IS NULL AND "isActive" AND role = 'ADMIN'`,
    )) as [{ n: number }]
  )[0].n;

const bothActiveAdmins = () =>
  ds.query(`UPDATE users SET "isActive" = true, role = 'ADMIN' WHERE id = ANY($1)`, [
    [a.actor.id, b.actor.id],
  ]);

/** Sends both changes together, round after round: one must win, the other be refused. */
async function atOnce(first: () => Promise<unknown>, second: () => Promise<unknown>) {
  for (let round = 1; round <= ROUNDS; round++) {
    await bothActiveAdmins();
    const results = await Promise.allSettled([first(), second()]);
    const refusals = results.flatMap((r) =>
      r.status === 'rejected' ? [(r.reason as Error).message] : [],
    );
    expect({ round, refusals, admins: await activeAdmins() }).toEqual({
      round,
      refusals: [REFUSED],
      admins: 1,
    });
  }
}

beforeAll(async () => {
  ds = await openTestDb();
  switchedOff = (
    (await ds.query(
      `SELECT id FROM users WHERE "deletedAt" IS NULL AND "isActive" AND role = 'ADMIN'`,
    )) as { id: string }[]
  ).map((u) => u.id);
  await ds.query(`UPDATE users SET "isActive" = false WHERE id = ANY($1)`, [switchedOff]);
  a = await newUser('a', 'ADMIN');
  b = await newUser('b', 'ADMIN');
  staff = await newUser('staff', 'SITE_SUPERVISOR');
});

beforeEach(bothActiveAdmins);

afterAll(async () => {
  const ids = [a, b, staff].map((u) => u.actor.id);
  await ds.query(`DELETE FROM audit_logs WHERE "userId" = ANY($1)`, [[boot.id, ...ids]]);
  await ds.query(`DELETE FROM users WHERE id = ANY($1)`, [ids]);
  await ds.query(`UPDATE users SET "isActive" = true WHERE id = ANY($1)`, [switchedOff]);
  await ds.destroy();
});

describe('at least one active Admin', () => {
  it('keeps one admin when two disable each other at once', async () => {
    await atOnce(
      () => disable(b, a),
      () => disable(a, b),
    );
  });

  it('keeps one admin when two demote each other at once', async () => {
    await atOnce(
      () => demote(b, a),
      () => demote(a, b),
    );
  });

  it('keeps one admin when one disables and one demotes', async () => {
    await atOnce(
      () => disable(b, a),
      () => demote(a, b),
    );
  });

  it('refuses to disable or demote the only active admin', async () => {
    await ds.query(`UPDATE users SET "isActive" = false WHERE id = $1`, [b.actor.id]);

    await expect(disable(a, b)).rejects.toThrow(REFUSED);
    await expect(demote(a, b)).rejects.toThrow(REFUSED);
    expect(await activeAdmins()).toBe(1);
  });

  it('still lets an admin change and disable other users', async () => {
    await expect(change(staff, a, 'SITE_SUPERVISOR', 'Int renamed')).resolves.toMatchObject({
      fullName: 'Int renamed',
    });
    await expect(disable(staff, a)).resolves.toMatchObject({ isActive: false });
    await expect(setUserActive(ds, staff.actor.id, true, a.actor)).resolves.toMatchObject({
      isActive: true,
    });
    await expect(demote(b, a)).resolves.toMatchObject({ role: 'MANAGER' });
    expect(await activeAdmins()).toBe(1);
  });
});
