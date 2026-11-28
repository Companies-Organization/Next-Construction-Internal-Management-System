/** Portal sign-ins: made by the admin, password shown once, never stored in clear (test database only). */
import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { verifyPassword } from '@/server/auth/password';
import { openTestDb } from '@/test/db';
import { dropFixture, makeFixture, type PortalFixture } from '@/test/portal-fixture';
import { login } from './auth.service';
import {
  createPortalUser,
  listPortalUsers,
  resetPortalUserPassword,
  setPortalUserActive,
} from './portal-user.service';

let ds: DataSource;
let f: PortalFixture;
const username = (n: string) => `int.${n}.${randomUUID().slice(0, 8)}`;

beforeAll(async () => {
  ds = await openTestDb();
  f = await makeFixture(ds);
});
afterAll(async () => {
  await dropFixture(ds, f);
  await ds.destroy();
});

const hashOf = async (id: string) =>
  (
    (await ds.query(`SELECT "passwordHash" AS h FROM users WHERE id = $1`, [id])) as [{ h: string }]
  )[0].h;

describe('create a portal user', () => {
  it('makes a CLIENT of that client with a generated password, hash only, must change', async () => {
    const name = username('new');
    const { user, password } = await createPortalUser(
      ds,
      { clientId: f.clientA, username: name, fullName: 'Ann Client' },
      f.admin,
    );
    expect(password.length).toBeGreaterThanOrEqual(12);
    const [row] = (await ds.query(
      `SELECT role, "clientId", "mustChangePassword", "isActive", "passwordHash" FROM users WHERE id = $1`,
      [user.id],
    )) as {
      role: string;
      clientId: string;
      mustChangePassword: boolean;
      isActive: boolean;
      passwordHash: string;
    }[];
    expect(row).toMatchObject({
      role: 'CLIENT',
      clientId: f.clientA,
      mustChangePassword: true,
      isActive: true,
    });
    expect(row!.passwordHash).not.toContain(password);
    expect(row!.passwordHash).toMatch(/^\$argon2/);
    expect(await verifyPassword(row!.passwordHash, password)).toBe(true);
    // The generated password signs in.
    const out = await login(ds, name, password, null);
    expect(out.ok).toBe(true);
  });

  it('keeps the password out of the audit log', async () => {
    const { user, password } = await createPortalUser(
      ds,
      { clientId: f.clientA, username: username('audit'), fullName: 'Audit Client' },
      f.admin,
    );
    await resetPortalUserPassword(ds, user.id, f.admin);
    const rows = (await ds.query(`SELECT * FROM audit_logs WHERE "entityId" = $1`, [
      user.id,
    ])) as unknown[];
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(rows)).not.toContain(password);
    expect(JSON.stringify(rows).toLowerCase()).not.toContain('argon2');
  });

  it('refuses a taken username and an unknown client', async () => {
    await expect(
      createPortalUser(
        ds,
        { clientId: f.clientA, username: f.userA.username, fullName: 'Dup' },
        f.admin,
      ),
    ).rejects.toMatchObject({ fieldErrors: { username: expect.any(Array) } });
    await expect(
      createPortalUser(
        ds,
        { clientId: randomUUID(), username: username('x'), fullName: 'No Client' },
        f.admin,
      ),
    ).rejects.toThrow();
  });

  it("lists only that client's users, with no secrets", async () => {
    const list = await listPortalUsers(ds, f.clientA);
    expect(list.some((u) => u.id === f.userA.id)).toBe(true);
    expect(list.some((u) => u.id === f.userB.id)).toBe(false);
    expect(JSON.stringify(list)).not.toMatch(/passwordHash|argon2/);
  });
});

describe('the database refuses a wrong role/client pairing', () => {
  const insert = (role: string, clientId: string | null) =>
    ds.query(
      `INSERT INTO users (username, "fullName", "passwordHash", role, "clientId")
       VALUES ($1, 'Check', 'x', $2, $3)`,
      [username('chk'), role, clientId],
    );

  it('CLIENT without a client', async () => {
    await expect(insert('CLIENT', null)).rejects.toThrow(/CHK_users_client/);
  });
  it('staff with a client', async () => {
    await expect(insert('MANAGER', f.clientA)).rejects.toThrow(/CHK_users_client/);
  });
});

describe('reset and disable', () => {
  it('reset gives a new password once, signs the client out and forces a change', async () => {
    const { user, password } = await createPortalUser(
      ds,
      { clientId: f.clientA, username: username('reset'), fullName: 'Reset Client' },
      f.admin,
    );
    const before = await hashOf(user.id);
    await ds.query(`UPDATE users SET "mustChangePassword" = false WHERE id = $1`, [user.id]);
    const again = await resetPortalUserPassword(ds, user.id, f.admin);
    expect(again.password).not.toBe(password);
    expect(again.password.length).toBeGreaterThanOrEqual(12);
    expect(await hashOf(user.id)).not.toBe(before);
    const [row] = (await ds.query(
      `SELECT "mustChangePassword", "tokenVersion" FROM users WHERE id = $1`,
      [user.id],
    )) as { mustChangePassword: boolean; tokenVersion: number }[];
    expect(row).toMatchObject({ mustChangePassword: true, tokenVersion: 1 });
  });

  it('disable stops sign-in; enable allows it again', async () => {
    const name = username('dis');
    const { user, password } = await createPortalUser(
      ds,
      { clientId: f.clientA, username: name, fullName: 'Disable Client' },
      f.admin,
    );
    await setPortalUserActive(ds, user.id, false, f.admin);
    expect(await login(ds, name, password, null)).toMatchObject({ ok: false, reason: 'disabled' });
    await setPortalUserActive(ds, user.id, true, f.admin);
    expect((await login(ds, name, password, null)).ok).toBe(true);
  });

  it('refuses to manage a staff user as a portal user', async () => {
    const [{ id }] = (await ds.query(
      `INSERT INTO users (username, "fullName", "passwordHash", role)
       VALUES ($1, 'Staff', 'x', 'MANAGER') RETURNING id`,
      [username('staff')],
    )) as [{ id: string }];
    try {
      await expect(resetPortalUserPassword(ds, id, f.admin)).rejects.toThrow();
      await expect(setPortalUserActive(ds, id, false, f.admin)).rejects.toThrow();
    } finally {
      await ds.query(`DELETE FROM users WHERE id = $1`, [id]);
    }
  });
});
