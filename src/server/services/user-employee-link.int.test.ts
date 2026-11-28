/** A site supervisor's account is linked to an employee (test database only). */
import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createUserSchema, updateUserSchema } from '@/lib/validation/user';
import { openTestDb } from '@/test/db';
import {
  addEmployee,
  dropWorkFixture,
  makeWorkFixture,
  type WorkFixture,
} from '@/test/work-fixture';
import { employeeHasHistory } from './employee.service';
import { createUser, linkableEmployees, listUsers, updateUser } from './user.service';

let ds: DataSource;
let f: WorkFixture;
let n = 0;

const create = (employeeId: string | null, role = 'SITE_SUPERVISOR') => {
  n += 1;
  const password = `Zz-${randomUUID()}`;
  return createUser(
    ds,
    createUserSchema.parse({
      username: `link${n}.${f.tag}`,
      email: '',
      fullName: `Link ${n}`,
      role,
      employeeId,
      password,
      confirmPassword: password,
    }),
    f.admin,
  );
};

const change = (id: string, username: string, role: string, employeeId: string | null) =>
  updateUser(
    ds,
    updateUserSchema.parse({ id, username, email: '', fullName: 'Changed', role, employeeId }),
    f.admin,
  );

beforeAll(async () => {
  ds = await openTestDb();
  f = await makeWorkFixture(ds);
});
afterAll(async () => {
  await ds.query(`DELETE FROM users WHERE username LIKE $1`, [`link%.${f.tag}`]);
  await dropWorkFixture(ds, f);
  await ds.destroy();
});

describe('employee link', () => {
  it('is saved for a supervisor, shown in the row and written to the audit', async () => {
    const emp = await addEmployee(ds, f, 'Linked');
    const row = await create(emp);
    expect(row.employeeId).toBe(emp);
    const [log] = (await ds.query(
      `SELECT "newValue" FROM audit_logs WHERE "entityType" = 'User' AND "entityId" = $1 AND action = 'CREATE'`,
      [row.id],
    )) as { newValue: Record<string, unknown> }[];
    expect(log!.newValue.employeeId).toBe(emp);
    const listed = (await listUsers(ds, { pageIndex: 0, pageSize: 500, sorting: [] })).rows.find(
      (u) => u.id === row.id,
    );
    expect(listed?.employeeId).toBe(emp);
  });

  it('no link is fine too', async () => {
    expect((await create(null)).employeeId).toBeNull();
  });

  it('one employee can have one account only', async () => {
    const emp = await addEmployee(ds, f, 'Single');
    await create(emp);
    await expect(create(emp)).rejects.toMatchObject({
      fieldErrors: { employeeId: expect.any(Array) },
    });
  });

  it('two accounts saved at once for the same employee: one wins', async () => {
    const emp = await addEmployee(ds, f, 'Race');
    const results = await Promise.allSettled([create(emp), create(emp)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    for (const r of results.filter((r) => r.status === 'rejected'))
      expect((r as PromiseRejectedResult).reason).toMatchObject({
        fieldErrors: { employeeId: expect.any(Array) },
      });
  });

  it('must be an existing, active employee', async () => {
    await expect(create(randomUUID())).rejects.toMatchObject({
      fieldErrors: { employeeId: expect.any(Array) },
    });
    const left = await addEmployee(ds, f, 'Left');
    await ds.query(
      `UPDATE employees SET status = 'LEFT', "leftDate" = '2026-01-01' WHERE id = $1`,
      [left],
    );
    await expect(create(left)).rejects.toMatchObject({
      fieldErrors: { employeeId: expect.any(Array) },
    });
    const gone = await addEmployee(ds, f, 'Gone');
    await ds.query(`UPDATE employees SET "deletedAt" = now() WHERE id = $1`, [gone]);
    await expect(create(gone)).rejects.toMatchObject({
      fieldErrors: { employeeId: expect.any(Array) },
    });
  });

  it('is moved, cleared and re-set on update; a changed role must drop it', async () => {
    const a = await addEmployee(ds, f, 'First');
    const b = await addEmployee(ds, f, 'Second');
    const row = await create(a);
    expect((await change(row.id, row.username, 'SITE_SUPERVISOR', b)).employeeId).toBe(b);
    expect((await change(row.id, row.username, 'SITE_SUPERVISOR', null)).employeeId).toBeNull();
    expect((await change(row.id, row.username, 'SITE_SUPERVISOR', a)).employeeId).toBe(a);
    // the schema refuses a link on another role...
    expect(
      updateUserSchema.safeParse({
        id: row.id,
        username: row.username,
        email: '',
        fullName: 'x',
        role: 'MANAGER',
        employeeId: a,
      }).success,
    ).toBe(false);
    // ...and with the link cleared the role may change; the employee is free again
    const demoted = await change(row.id, row.username, 'MANAGER', null);
    expect(demoted).toMatchObject({ role: 'MANAGER', employeeId: null });
    expect((await create(a)).employeeId).toBe(a);
  });

  it('the database refuses a link on a user who is not a supervisor', async () => {
    const emp = await addEmployee(ds, f, 'Db');
    await expect(
      ds.query(`UPDATE users SET "employeeId" = $2 WHERE id = $1`, [f.manager.id, emp]),
    ).rejects.toThrow(/CHK_users_employee/);
  });

  it('the database refuses one employee on two live users', async () => {
    const emp = await addEmployee(ds, f, 'DbTwo');
    await create(emp);
    await expect(
      ds.query(`UPDATE users SET "employeeId" = $2 WHERE id = $1`, [f.unlinked.id, emp]),
    ).rejects.toThrow(/UQ_users_employee/);
  });

  it('an employee with an account is history: cannot be deleted', async () => {
    const emp = await addEmployee(ds, f, 'Hist');
    expect(await employeeHasHistory(ds.manager, emp)).toBe(false);
    await create(emp);
    expect(await employeeHasHistory(ds.manager, emp)).toBe(true);
  });
});

describe('employees that can be linked', () => {
  it('lists active employees without an account, plus the one this user already has', async () => {
    const free = await addEmployee(ds, f, 'Free');
    const taken = await addEmployee(ds, f, 'Taken');
    const left = await addEmployee(ds, f, 'Gone2');
    await ds.query(
      `UPDATE employees SET status = 'LEFT', "leftDate" = '2026-01-01' WHERE id = $1`,
      [left],
    );
    const owner = await create(taken);

    const forNew = (await linkableEmployees(ds, null)).map((o) => o.value);
    expect(forNew).toContain(free);
    expect(forNew).not.toContain(taken);
    expect(forNew).not.toContain(left);

    const forOwner = (await linkableEmployees(ds, owner.id)).map((o) => o.value);
    expect(forOwner).toContain(taken);
    expect(forOwner).toContain(free);
  });

  it('labels each employee with name and number', async () => {
    const emp = await addEmployee(ds, f, 'Labelled', 'Person');
    const opt = (await linkableEmployees(ds, null)).find((o) => o.value === emp);
    expect(opt?.label).toMatch(/Labelled Person/);
  });
});
