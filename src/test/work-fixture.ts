/**
 * Rows for the plan / progress / supervisor integration tests (test database only), on top of the
 * portal fixture: employees, supervisor users linked to them, and attendance. `dropWorkFixture`
 * removes everything these tests made.
 */
import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { createUserSchema } from '@/lib/validation/user';
import { createUser } from '@/server/services/user.service';
import type { Actor } from '@/server/services/types';
import { dropFixture, makeFixture, type PortalFixture } from './portal-fixture';

export interface WorkUser {
  id: string;
  username: string;
  actor: Actor;
  employeeId: string | null;
}

export interface WorkFixture extends PortalFixture {
  employeeTypeId: string;
  employeeIds: string[];
  /** Linked to an employee who supervises site A1. */
  supervisor1: WorkUser;
  /** Linked to an employee who supervises site A2. */
  supervisor2: WorkUser;
  /** A Site Supervisor account with no employee linked. */
  unlinked: WorkUser;
  manager: WorkUser;
  /** Supervises site A1 / site A2. */
  supervisorEmployee1: string;
  supervisorEmployee2: string;
}

export async function addEmployee(
  ds: DataSource,
  f: Pick<WorkFixture, 'tag' | 'employeeTypeId' | 'employeeIds'>,
  firstName: string,
  lastName = 'Worker',
): Promise<string> {
  const n = f.employeeIds.length + 1;
  const [{ id }] = (await ds.query(
    `INSERT INTO employees ("employeeNo", "firstName", "lastName", nic, "dateOfBirth", gender, "primaryTypeId",
        "skillLevel", "employmentType", "payRate", "joinDate", "addressLine", city, district, province)
     VALUES ($1, $2, $3, $4, '1990-01-01', 'MALE', $5, 'UNSKILLED', 'DAILY_WAGE', 3000, '2025-01-01',
        '1 Test Road', 'Kandy', 'Kandy', 'Central')
     RETURNING id`,
    [
      `T${f.tag}${n}`.slice(0, 20),
      firstName,
      lastName,
      `${Math.floor(Math.random() * 1e9)
        .toString()
        .padStart(9, '0')}V`,
      f.employeeTypeId,
    ],
  )) as [{ id: string }];
  f.employeeIds.push(id);
  return id;
}

/** Puts the employee on the site (once) and marks the day. */
export async function markAttendance(
  ds: DataSource,
  employeeId: string,
  siteId: string,
  date: string,
  status: 'PRESENT' | 'HALF_DAY' | 'ABSENT' | 'LEAVE',
  opts: { deleted?: boolean } = {},
): Promise<void> {
  const found = (await ds.query(
    `SELECT id FROM site_assignments WHERE "employeeId" = $1 AND "siteId" = $2`,
    [employeeId, siteId],
  )) as { id: string }[];
  const assignmentId =
    found[0]?.id ??
    (
      (await ds.query(
        `INSERT INTO site_assignments ("employeeId", "siteId", "startDate") VALUES ($1, $2, '2026-01-01') RETURNING id`,
        [employeeId, siteId],
      )) as [{ id: string }]
    )[0].id;
  await ds.query(
    `INSERT INTO attendance ("employeeId", "siteId", "assignmentId", date, status, "dayFraction", "deletedAt")
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      employeeId,
      siteId,
      assignmentId,
      date,
      status,
      status === 'PRESENT' ? '1.00' : status === 'HALF_DAY' ? '0.50' : '0.00',
      opts.deleted ? new Date() : null,
    ],
  );
}

async function staffUser(
  ds: DataSource,
  f: PortalFixture,
  name: string,
  role: 'SITE_SUPERVISOR' | 'MANAGER',
  employeeId: string | null,
): Promise<WorkUser> {
  const password = `Zz-${randomUUID()}`;
  const username = `int.${name}.${f.tag}`;
  const fullName = `Int ${name}`;
  const { id } = await createUser(
    ds,
    createUserSchema.parse({
      username,
      email: '',
      fullName,
      role,
      employeeId,
      password,
      confirmPassword: password,
    }),
    f.admin,
  );
  return { id, username, actor: { id, fullName, role }, employeeId };
}

export async function makeWorkFixture(ds: DataSource): Promise<WorkFixture> {
  const base = await makeFixture(ds);
  const [{ id: employeeTypeId }] = (await ds.query(
    `INSERT INTO employee_types (name) VALUES ($1) RETURNING id`,
    [`ET ${base.tag}`],
  )) as [{ id: string }];
  const f = { ...base, employeeTypeId, employeeIds: [] as string[] } as WorkFixture;
  f.supervisorEmployee1 = await addEmployee(ds, f, 'Sunil', 'Supervisor');
  f.supervisorEmployee2 = await addEmployee(ds, f, 'Saman', 'Supervisor');
  await ds.query(`UPDATE sites SET "supervisorId" = $2 WHERE id = $1`, [
    f.siteA1,
    f.supervisorEmployee1,
  ]);
  await ds.query(`UPDATE sites SET "supervisorId" = $2 WHERE id = $1`, [
    f.siteA2,
    f.supervisorEmployee2,
  ]);
  f.supervisor1 = await staffUser(ds, f, 'sup1', 'SITE_SUPERVISOR', f.supervisorEmployee1);
  f.supervisor2 = await staffUser(ds, f, 'sup2', 'SITE_SUPERVISOR', f.supervisorEmployee2);
  f.unlinked = await staffUser(ds, f, 'unl', 'SITE_SUPERVISOR', null);
  f.manager = await staffUser(ds, f, 'mgr', 'MANAGER', null);
  return f;
}

export async function dropWorkFixture(ds: DataSource, f: WorkFixture): Promise<void> {
  const sites = [f.siteA1, f.siteA2, f.siteB];
  const staff = [f.supervisor1.id, f.supervisor2.id, f.unlinked.id, f.manager.id];
  const q = (sql: string, list: string[]) => ds.query(sql, [list]);
  await q(`DELETE FROM attendance WHERE "siteId" = ANY($1)`, sites);
  await q(`DELETE FROM site_assignments WHERE "siteId" = ANY($1)`, sites);
  await q(`DELETE FROM site_daily_progress WHERE "siteId" = ANY($1)`, sites);
  await q(`DELETE FROM site_plan_tasks WHERE "siteId" = ANY($1)`, sites);
  // Sites point at the supervisors; dropFixture deletes the sites.
  await dropFixture(ds, f);
  await q(`DELETE FROM refresh_tokens WHERE "userId" = ANY($1)`, staff);
  await ds.query(`DELETE FROM stored_files WHERE "createdBy" = ANY($1)`, [staff]);
  await q(`DELETE FROM users WHERE id = ANY($1)`, staff);
  await q(`DELETE FROM employees WHERE id = ANY($1)`, f.employeeIds);
  await ds.query(`DELETE FROM employee_types WHERE id = $1`, [f.employeeTypeId]);
  await ds.query(`DELETE FROM audit_logs WHERE "userId" = ANY($1) OR "entityId" = ANY($2)`, [
    staff,
    [...staff, ...f.employeeIds],
  ]);
}
