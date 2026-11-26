import 'server-only';
import type { DataSource, EntityManager } from 'typeorm';
import { computeDay, todayStatus, type AttendanceStatus, type TodayStatus } from '@/lib/attendance';
import { formatDate } from '@/lib/format';
import { t } from '@/lib/strings/en';
import type {
  AssignData,
  AttendanceSheetData,
  UpdateAssignmentData,
} from '@/lib/validation/attendance';
import { AppError } from '@/server/auth/errors';
import { Attendance, Employee, Site, SiteAssignment } from '@/server/entities';
import { recordAudit } from './audit.service';
import type { Actor } from './types';

const FIX = 'Please fix the highlighted fields.';
const OPEN_SITE_STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'ON_HOLD'];
export const todayIso = (): string =>
  new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });
const empName = (e: { firstName: string; lastName: string; employeeNo: string }) =>
  `${e.employeeNo} ${e.firstName} ${e.lastName}`;
const period = (start: string, end: string | null) =>
  `${formatDate(start)} – ${end ? formatDate(end) : t.workforce.noEnd}`;

// ---------- Shapes ----------

export interface TodayInfo {
  status: TodayStatus;
  siteId: string | null;
  siteNo: string | null;
  siteName: string | null;
  checkIn: string | null;
  checkOut: string | null;
}

export interface AssignmentRow {
  id: string;
  employeeId: string;
  employeeNo: string;
  employeeName: string;
  employeeType: string;
  photoFileId: string | null;
  siteId: string;
  siteNo: string;
  siteName: string;
  startDate: string;
  endDate: string | null;
  roleOnSite: string | null;
  notes: string | null;
  /** current | upcoming | past, relative to today */
  phase: 'current' | 'upcoming' | 'past';
  daysMarked: number;
  today: TodayInfo | null;
}

export interface SheetRow {
  employeeId: string;
  employeeNo: string;
  employeeName: string;
  employeeType: string;
  photoFileId: string | null;
  roleOnSite: string | null;
  /** Pay run number when this day is already paid (the row is then read-only). */
  paidIn: string | null;
  attendance: {
    status: AttendanceStatus;
    checkIn: string | null;
    checkOut: string | null;
    breakMinutes: number;
    workedMinutes: number | null;
    otMinutes: number;
    notes: string | null;
  } | null;
}

export interface MonthDay {
  date: string;
  status: AttendanceStatus;
  siteNo: string;
  siteName: string;
  checkIn: string | null;
  checkOut: string | null;
  workedMinutes: number | null;
  otMinutes: number;
  dayFraction: string;
  notes: string | null;
}

export interface MonthTotals {
  /** Paid days: full = 1, half = 0.5 */
  paidDays: string;
  present: number;
  halfDays: number;
  absent: number;
  leave: number;
  workedMinutes: number;
  otMinutes: number;
}

export interface SiteMonthRow {
  employeeId: string;
  employeeNo: string;
  employeeName: string;
  employeeType: string;
  /** date → status for days marked at this site */
  days: Record<string, AttendanceStatus>;
  totals: MonthTotals;
}

// ---------- Helpers ----------

function phaseOf(start: string, end: string | null, today: string): AssignmentRow['phase'] {
  if (start > today) return 'upcoming';
  if (end && end < today) return 'past';
  return 'current';
}

async function lockSite(em: EntityManager, siteId: string): Promise<Site> {
  await em.query(`SELECT 1 FROM sites WHERE id = $1 AND "deletedAt" IS NULL FOR UPDATE`, [siteId]);
  const site = await em.getRepository(Site).findOne({ where: { id: siteId } });
  if (!site) throw new AppError('Site not found.');
  return site;
}

/** Other assignments of this employee that overlap the period. */
async function overlapping(
  em: EntityManager,
  employeeId: string,
  start: string,
  end: string | null,
  exceptId?: string,
) {
  return (await em.query(
    `SELECT a.id, a."startDate"::text AS "startDate", a."endDate"::text AS "endDate", s."siteNo", s.name
       FROM site_assignments a JOIN sites s ON s.id = a."siteId"
      WHERE a."employeeId" = $1 AND a."deletedAt" IS NULL AND ($4::uuid IS NULL OR a.id <> $4)
        AND daterange(a."startDate", a."endDate", '[]') && daterange($2::date, $3::date, '[]')`,
    [employeeId, start, end, exceptId ?? null],
  )) as { id: string; startDate: string; endDate: string | null; siteNo: string; name: string }[];
}

/** First and last day with attendance under an assignment. */
async function markedRange(em: EntityManager, assignmentId: string) {
  const [r] = (await em.query(
    `SELECT min(date)::text AS first, max(date)::text AS last, count(*)::int AS n
       FROM attendance WHERE "assignmentId" = $1 AND "deletedAt" IS NULL`,
    [assignmentId],
  )) as [{ first: string | null; last: string | null; n: number }];
  return r;
}

const isExclusionViolation = (err: unknown) =>
  typeof err === 'object' &&
  err !== null &&
  'code' in err &&
  (err as { code: unknown }).code === '23P01';

// ---------- Today's status ----------

export async function todayInfo(
  ds: DataSource | EntityManager,
  employeeIds: string[],
): Promise<Map<string, TodayInfo>> {
  const out = new Map<string, TodayInfo>();
  if (!employeeIds.length) return out;
  const today = todayIso();
  const rows = (await ds.query(
    `SELECT e.id AS "employeeId",
            att.status AS "attStatus", att."checkIn"::text AS "checkIn", att."checkOut"::text AS "checkOut",
            COALESCE(att."siteId", asg."siteId") AS "siteId",
            s."siteNo", s.name AS "siteName",
            (asg.id IS NOT NULL) AS "assigned"
       FROM employees e
       LEFT JOIN attendance att ON att."employeeId" = e.id AND att.date = $2 AND att."deletedAt" IS NULL
       LEFT JOIN site_assignments asg ON asg."employeeId" = e.id AND asg."deletedAt" IS NULL
            AND asg."startDate" <= $2 AND (asg."endDate" IS NULL OR asg."endDate" >= $2)
       LEFT JOIN sites s ON s.id = COALESCE(att."siteId", asg."siteId")
      WHERE e.id = ANY($1)`,
    [employeeIds, today],
  )) as {
    employeeId: string;
    attStatus: AttendanceStatus | null;
    checkIn: string | null;
    checkOut: string | null;
    siteId: string | null;
    siteNo: string | null;
    siteName: string | null;
    assigned: boolean;
  }[];
  for (const r of rows) {
    const checkIn = r.checkIn?.slice(0, 5) ?? null;
    const checkOut = r.checkOut?.slice(0, 5) ?? null;
    out.set(r.employeeId, {
      status: todayStatus({
        assignedToday: r.assigned,
        attendance: r.attStatus ? { status: r.attStatus, checkIn, checkOut } : null,
      }),
      siteId: r.siteId,
      siteNo: r.siteNo,
      siteName: r.siteName,
      checkIn,
      checkOut,
    });
  }
  return out;
}

/** SQL condition (for employee lists) matching the chosen today-statuses. `e` is the employees alias. */
export function todayStatusSql(statuses: string[]): string {
  const hasAtt = `EXISTS (SELECT 1 FROM attendance x WHERE x."employeeId" = e.id AND x.date = :today AND x."deletedAt" IS NULL`;
  const assigned = `EXISTS (SELECT 1 FROM site_assignments y WHERE y."employeeId" = e.id AND y."deletedAt" IS NULL AND y."startDate" <= :today AND (y."endDate" IS NULL OR y."endDate" >= :today))`;
  const parts: Record<string, string> = {
    WORKING: `${hasAtt} AND x.status IN ('PRESENT','HALF_DAY') AND x."checkIn" IS NOT NULL AND x."checkOut" IS NULL)`,
    DONE_FOR_DAY: `${hasAtt} AND x.status IN ('PRESENT','HALF_DAY') AND (x."checkOut" IS NOT NULL OR x."checkIn" IS NULL))`,
    NOT_WORKING: `${hasAtt} AND x.status IN ('ABSENT','LEAVE'))`,
    ASSIGNED_NOT_IN: `(NOT ${hasAtt}) AND ${assigned})`,
    AVAILABLE: `(NOT ${hasAtt}) AND NOT ${assigned})`,
  };
  const chosen = statuses.map((s) => parts[s]).filter(Boolean);
  return chosen.length ? `(${chosen.join(' OR ')})` : 'TRUE';
}

// ---------- Assignments ----------

async function toAssignmentRows(
  ds: DataSource,
  where: string,
  params: unknown[],
): Promise<AssignmentRow[]> {
  const rows = (await ds.query(
    `SELECT a.id, a."employeeId", e."employeeNo", e."firstName", e."lastName", e."photoFileId", t.name AS "employeeType",
            a."siteId", s."siteNo", s.name AS "siteName", a."startDate"::text AS "startDate", a."endDate"::text AS "endDate",
            a."roleOnSite", a.notes,
            (SELECT count(*)::int FROM attendance x WHERE x."assignmentId" = a.id AND x."deletedAt" IS NULL) AS "daysMarked"
       FROM site_assignments a
       JOIN employees e ON e.id = a."employeeId"
       JOIN employee_types t ON t.id = e."primaryTypeId"
       JOIN sites s ON s.id = a."siteId"
      WHERE a."deletedAt" IS NULL AND ${where}
      ORDER BY a."startDate" DESC, e."firstName", e."lastName"`,
    params,
  )) as (Omit<AssignmentRow, 'employeeName' | 'phase' | 'today'> & {
    firstName: string;
    lastName: string;
  })[];
  const today = todayIso();
  const infos = await todayInfo(ds, [...new Set(rows.map((r) => r.employeeId))]);
  return rows.map(({ firstName, lastName, ...r }) => {
    const phase = phaseOf(r.startDate, r.endDate, today);
    return {
      ...r,
      employeeName: `${firstName} ${lastName}`,
      phase,
      today: phase === 'current' ? (infos.get(r.employeeId) ?? null) : null,
    };
  });
}

export const listSiteAssignments = (ds: DataSource, siteId: string) =>
  toAssignmentRows(ds, `a."siteId" = $1`, [siteId]);
export const listEmployeeAssignments = (ds: DataSource, employeeId: string) =>
  toAssignmentRows(ds, `a."employeeId" = $1`, [employeeId]);

/** Active employees for the assign dialog, with where each one is today. */
export async function assignableEmployees(ds: DataSource) {
  const rows = (await ds.query(
    `SELECT e.id, e."employeeNo", e."firstName", e."lastName", t.name AS type
       FROM employees e JOIN employee_types t ON t.id = e."primaryTypeId"
      WHERE e."deletedAt" IS NULL AND e.status = 'ACTIVE' ORDER BY e."firstName", e."lastName"`,
  )) as { id: string; employeeNo: string; firstName: string; lastName: string; type: string }[];
  const infos = await todayInfo(
    ds,
    rows.map((r) => r.id),
  );
  return rows.map((r) => {
    const info = infos.get(r.id);
    return {
      value: r.id,
      label: `${r.firstName} ${r.lastName} · ${r.type} (${r.employeeNo})`,
      onSite: info?.siteNo ? `${info.siteNo} · ${info.siteName}` : null,
    };
  });
}

export async function assignEmployees(
  ds: DataSource,
  input: AssignData,
  actor: Actor,
): Promise<number> {
  try {
    return await ds.transaction(async (em) => {
      const site = await lockSite(em, input.siteId);
      if (!OPEN_SITE_STATUSES.includes(site.status)) {
        throw new AppError(
          `${site.siteNo} is ${t.sites.statuses[site.status].toLowerCase()}. Workers can only be assigned to running sites.`,
        );
      }
      const employees = await em
        .getRepository(Employee)
        .find({ where: input.employeeIds.map((id) => ({ id })) });
      const problems: string[] = [];
      for (const id of input.employeeIds) {
        const e = employees.find((x) => x.id === id);
        if (!e) {
          problems.push('An employee was not found.');
          continue;
        }
        if (e.status !== 'ACTIVE')
          problems.push(t.workforce.errors.notActive(empName(e), t.employees.statuses[e.status]));
        if (input.startDate < e.joinDate)
          problems.push(t.workforce.errors.beforeJoin(empName(e), formatDate(e.joinDate)));
        for (const o of await overlapping(em, id, input.startDate, input.endDate)) {
          problems.push(
            t.workforce.errors.overlap(
              empName(e),
              `${o.siteNo} · ${o.name}`,
              period(o.startDate, o.endDate),
            ),
          );
        }
      }
      if (problems.length) throw new AppError(problems.join(' '), { employeeIds: problems });

      const repo = em.getRepository(SiteAssignment);
      for (const e of employees) {
        const a = repo.create({
          employeeId: e.id,
          siteId: site.id,
          startDate: input.startDate,
          endDate: input.endDate,
          roleOnSite: input.roleOnSite,
          notes: input.notes,
          createdBy: actor.id,
          updatedBy: actor.id,
        });
        await repo.save(a);
        const detail = `${site.siteNo} · ${site.name}: ${period(input.startDate, input.endDate)}`;
        await recordAudit(em, actor, {
          entityType: 'Employee',
          entityId: e.id,
          action: 'UPDATE',
          newValue: { siteAssigned: detail },
        });
        await recordAudit(em, actor, {
          entityType: 'Site',
          entityId: site.id,
          action: 'UPDATE',
          newValue: { workerAssigned: `${empName(e)} — ${period(input.startDate, input.endDate)}` },
        });
      }
      return employees.length;
    });
  } catch (err) {
    // Two people assigning the same worker at the same moment: the database refuses the second.
    if (isExclusionViolation(err)) throw new AppError(t.workforce.errors.overlapRace);
    throw err;
  }
}

export async function updateAssignment(
  ds: DataSource,
  input: UpdateAssignmentData,
  actor: Actor,
): Promise<void> {
  try {
    await ds.transaction(async (em) => {
      const a = await em
        .getRepository(SiteAssignment)
        .findOne({ where: { id: input.id }, relations: { employee: true, site: true } });
      if (!a) throw new AppError('Assignment not found.');
      await lockSite(em, a.siteId);
      const marked = await markedRange(em, a.id);
      if (marked.first && input.startDate > marked.first) {
        throw new AppError(FIX, {
          startDate: [t.workforce.errors.startAfterMarked(formatDate(marked.first))],
        });
      }
      if (marked.last && input.endDate && input.endDate < marked.last) {
        throw new AppError(FIX, {
          endDate: [t.workforce.errors.endBeforeMarked(formatDate(marked.last))],
        });
      }
      if (input.startDate < a.employee.joinDate) {
        throw new AppError(FIX, {
          startDate: [
            t.workforce.errors.beforeJoin(empName(a.employee), formatDate(a.employee.joinDate)),
          ],
        });
      }
      const clash = (await overlapping(em, a.employeeId, input.startDate, input.endDate, a.id))[0];
      if (clash) {
        throw new AppError(FIX, {
          startDate: [
            t.workforce.errors.overlap(
              empName(a.employee),
              `${clash.siteNo} · ${clash.name}`,
              period(clash.startDate, clash.endDate),
            ),
          ],
        });
      }
      const before = {
        period: period(a.startDate, a.endDate),
        roleOnSite: a.roleOnSite,
        notes: a.notes,
      };
      Object.assign(a, {
        startDate: input.startDate,
        endDate: input.endDate,
        roleOnSite: input.roleOnSite,
        notes: input.notes,
        updatedBy: actor.id,
      });
      Object.assign(a, { employee: undefined, site: undefined });
      await em.getRepository(SiteAssignment).save(a);
      const after = {
        period: period(a.startDate, a.endDate),
        roleOnSite: a.roleOnSite,
        notes: a.notes,
      };
      if (JSON.stringify(before) !== JSON.stringify(after)) {
        await recordAudit(em, actor, {
          entityType: 'Employee',
          entityId: a.employeeId,
          action: 'UPDATE',
          oldValue: { siteAssignment: before.period },
          newValue: { siteAssignment: after.period },
        });
      }
    });
  } catch (err) {
    if (isExclusionViolation(err)) throw new AppError(t.workforce.errors.overlapRace);
    throw err;
  }
}

/** Removes an assignment made by mistake; only possible when no attendance was marked under it. */
export async function deleteAssignment(ds: DataSource, id: string, actor: Actor): Promise<void> {
  await ds.transaction(async (em) => {
    const a = await em
      .getRepository(SiteAssignment)
      .findOne({ where: { id }, relations: { employee: true, site: true } });
    if (!a) throw new AppError('Assignment not found.');
    await lockSite(em, a.siteId);
    if ((await markedRange(em, a.id)).n > 0) throw new AppError(t.workforce.errors.hasAttendance);
    await em.getRepository(SiteAssignment).softDelete(id);
    await recordAudit(em, actor, {
      entityType: 'Employee',
      entityId: a.employeeId,
      action: 'UPDATE',
      oldValue: {
        siteAssigned: `${a.site.siteNo} · ${a.site.name}: ${period(a.startDate, a.endDate)}`,
      },
      newValue: { siteAssigned: null },
    });
  });
}

// ---------- Attendance ----------

export async function getAttendanceSheet(
  ds: DataSource,
  siteId: string,
  date: string,
): Promise<SheetRow[]> {
  const rows = (await ds.query(
    `SELECT e.id AS "employeeId", e."employeeNo", e."firstName", e."lastName", e."photoFileId", t.name AS "employeeType", a."roleOnSite",
            att.status, att."checkIn"::text AS "checkIn", att."checkOut"::text AS "checkOut", att."breakMinutes",
            att."workedMinutes", att."otMinutes", att.notes,
            (SELECT r."payRunNo" FROM pay_run_lines l JOIN pay_runs r ON r.id = l."payRunId"
              WHERE l."employeeId" = e.id AND NOT l.cancelled AND l."deletedAt" IS NULL
                AND $2::date BETWEEN l."periodFrom" AND l."periodTo" LIMIT 1) AS "paidIn"
       FROM site_assignments a
       JOIN employees e ON e.id = a."employeeId"
       JOIN employee_types t ON t.id = e."primaryTypeId"
       LEFT JOIN attendance att ON att."employeeId" = e.id AND att.date = $2 AND att."deletedAt" IS NULL
      WHERE a."siteId" = $1 AND a."deletedAt" IS NULL AND a."startDate" <= $2 AND (a."endDate" IS NULL OR a."endDate" >= $2)
      ORDER BY e."firstName", e."lastName"`,
    [siteId, date],
  )) as {
    employeeId: string;
    employeeNo: string;
    firstName: string;
    lastName: string;
    photoFileId: string | null;
    employeeType: string;
    roleOnSite: string | null;
    status: AttendanceStatus | null;
    checkIn: string | null;
    checkOut: string | null;
    breakMinutes: number | null;
    workedMinutes: number | null;
    otMinutes: number | null;
    notes: string | null;
    paidIn: string | null;
  }[];
  return rows.map((r) => ({
    employeeId: r.employeeId,
    employeeNo: r.employeeNo,
    employeeName: `${r.firstName} ${r.lastName}`,
    employeeType: r.employeeType,
    photoFileId: r.photoFileId,
    roleOnSite: r.roleOnSite,
    paidIn: r.paidIn,
    attendance: r.status
      ? {
          status: r.status,
          checkIn: r.checkIn?.slice(0, 5) ?? null,
          checkOut: r.checkOut?.slice(0, 5) ?? null,
          breakMinutes: r.breakMinutes ?? 0,
          workedMinutes: r.workedMinutes,
          otMinutes: r.otMinutes ?? 0,
          notes: r.notes,
        }
      : null,
  }));
}

const describe = (a: {
  status: AttendanceStatus;
  checkIn: string | null;
  checkOut: string | null;
  breakMinutes: number;
}) =>
  `${t.workforce.attendanceStatuses[a.status]}${a.checkIn ? ` ${a.checkIn}–${a.checkOut ?? '…'}` : ''}${a.checkIn && a.breakMinutes ? ` (${a.breakMinutes}m break)` : ''}`;

/**
 * The pay run that already paid this employee for this date, if any. Locks the employee row
 * first so a pay run being created at the same moment waits for this save (and vice versa).
 */
export async function paidRunFor(
  em: EntityManager,
  employeeId: string,
  date: string,
): Promise<string | null> {
  await em.query(`SELECT 1 FROM employees WHERE id = $1 FOR UPDATE`, [employeeId]);
  const [r] = (await em.query(
    `SELECT r."payRunNo" FROM pay_run_lines l JOIN pay_runs r ON r.id = l."payRunId"
      WHERE l."employeeId" = $1 AND NOT l.cancelled AND l."deletedAt" IS NULL
        AND $2::date BETWEEN l."periodFrom" AND l."periodTo" LIMIT 1`,
    [employeeId, date],
  )) as { payRunNo: string }[];
  return r?.payRunNo ?? null;
}

/** Saves a site's day. Rows with status null remove an existing mark. Returns how many rows changed. */
export async function saveAttendanceSheet(
  ds: DataSource,
  input: AttendanceSheetData,
  actor: Actor,
): Promise<number> {
  return ds.transaction(async (em) => {
    const site = await lockSite(em, input.siteId);
    const repo = em.getRepository(Attendance);
    const errors: Record<string, string[]> = {};
    let changed = 0;

    for (const [i, row] of input.rows.entries()) {
      const [asg] = (await em.query(
        `SELECT a.id FROM site_assignments a WHERE a."employeeId" = $1 AND a."siteId" = $2 AND a."deletedAt" IS NULL
            AND a."startDate" <= $3 AND (a."endDate" IS NULL OR a."endDate" >= $3)`,
        [row.employeeId, site.id, input.date],
      )) as { id: string }[];
      const employee = await em.getRepository(Employee).findOne({ where: { id: row.employeeId } });
      if (!asg || !employee) {
        errors[`rows.${i}.status`] = [t.workforce.errors.notAssignedThatDay];
        continue;
      }
      if (
        row.status &&
        (input.date < employee.joinDate || (employee.leftDate && input.date > employee.leftDate))
      ) {
        errors[`rows.${i}.status`] = [t.workforce.errors.notEmployedThatDay];
        continue;
      }
      const existing = await repo.findOne({
        where: { employeeId: row.employeeId, date: input.date },
      });
      if (existing && existing.siteId !== site.id) {
        errors[`rows.${i}.status`] = [t.workforce.errors.markedElsewhere];
        continue;
      }

      const paidIn = async () => {
        const no = await paidRunFor(em, row.employeeId, input.date);
        if (no) errors[`rows.${i}.status`] = [t.workforce.errors.alreadyPaid(no)];
        return !!no;
      };

      if (!row.status) {
        if (existing) {
          if (await paidIn()) continue;
          await repo.softDelete(existing.id);
          await recordAudit(em, actor, {
            entityType: 'Attendance',
            entityId: existing.id,
            action: 'DELETE',
            oldValue: {
              employee: empName(employee),
              site: site.siteNo,
              date: input.date,
              day: describe(existing),
            },
          });
          changed++;
        }
        continue;
      }

      const calc = computeDay({
        status: row.status,
        checkIn: row.checkIn,
        checkOut: row.checkOut,
        breakMinutes: row.breakMinutes,
      });
      const values = {
        status: row.status,
        checkIn: row.checkIn,
        checkOut: row.checkOut,
        breakMinutes: row.breakMinutes,
        workedMinutes: calc.workedMinutes,
        otMinutes: calc.otMinutes,
        dayFraction: calc.dayFraction,
        notes: row.notes,
      };
      if (existing) {
        const before = describe({
          ...existing,
          checkIn: existing.checkIn?.slice(0, 5) ?? null,
          checkOut: existing.checkOut?.slice(0, 5) ?? null,
        });
        const after = describe(values);
        if (before === after && existing.notes === values.notes) continue;
        if (await paidIn()) continue;
        Object.assign(existing, values, { assignmentId: asg.id, updatedBy: actor.id });
        await repo.save(existing);
        await recordAudit(em, actor, {
          entityType: 'Attendance',
          entityId: existing.id,
          action: 'UPDATE',
          oldValue: {
            employee: empName(employee),
            site: site.siteNo,
            date: input.date,
            day: before,
          },
          newValue: { day: after, notes: values.notes },
        });
      } else {
        if (await paidIn()) continue;
        const rec = repo.create({
          ...values,
          employeeId: row.employeeId,
          siteId: site.id,
          assignmentId: asg.id,
          date: input.date,
          createdBy: actor.id,
          updatedBy: actor.id,
        });
        await repo.save(rec);
        await recordAudit(em, actor, {
          entityType: 'Attendance',
          entityId: rec.id,
          action: 'CREATE',
          newValue: {
            employee: empName(employee),
            site: site.siteNo,
            date: input.date,
            day: describe(values),
          },
        });
      }
      changed++;
    }
    if (Object.keys(errors).length) throw new AppError(FIX, errors);
    return changed;
  });
}

function totalsOf(
  days: {
    status: AttendanceStatus;
    workedMinutes: number | null;
    otMinutes: number;
    dayFraction: string;
  }[],
): MonthTotals {
  const halves = days.reduce((a, d) => a + Math.round(Number(d.dayFraction) * 2), 0);
  return {
    paidDays: (halves / 2).toFixed(1),
    present: days.filter((d) => d.status === 'PRESENT').length,
    halfDays: days.filter((d) => d.status === 'HALF_DAY').length,
    absent: days.filter((d) => d.status === 'ABSENT').length,
    leave: days.filter((d) => d.status === 'LEAVE').length,
    workedMinutes: days.reduce((a, d) => a + (d.workedMinutes ?? 0), 0),
    otMinutes: days.reduce((a, d) => a + d.otMinutes, 0),
  };
}

function monthRange(month: string): [string, string] {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [`${month}-01`, `${month}-${String(last).padStart(2, '0')}`];
}

export async function getEmployeeMonth(
  ds: DataSource,
  employeeId: string,
  month: string,
): Promise<{ days: MonthDay[]; totals: MonthTotals }> {
  const [from, to] = monthRange(month);
  const rows = (await ds.query(
    `SELECT att.date::text AS date, att.status, s."siteNo", s.name AS "siteName", att."checkIn"::text AS "checkIn", att."checkOut"::text AS "checkOut",
            att."workedMinutes", att."otMinutes", att."dayFraction", att.notes
       FROM attendance att JOIN sites s ON s.id = att."siteId"
      WHERE att."employeeId" = $1 AND att."deletedAt" IS NULL AND att.date BETWEEN $2 AND $3
      ORDER BY att.date`,
    [employeeId, from, to],
  )) as MonthDay[];
  const days = rows.map((r) => ({
    ...r,
    checkIn: r.checkIn?.slice(0, 5) ?? null,
    checkOut: r.checkOut?.slice(0, 5) ?? null,
  }));
  return { days, totals: totalsOf(days) };
}

/** Employees × days grid for one site and month. */
export async function getSiteMonth(
  ds: DataSource,
  siteId: string,
  month: string,
): Promise<{ from: string; to: string; rows: SiteMonthRow[] }> {
  const [from, to] = monthRange(month);
  const people = (await ds.query(
    `SELECT DISTINCT e.id, e."employeeNo", e."firstName", e."lastName", t.name AS type
       FROM site_assignments a JOIN employees e ON e.id = a."employeeId" JOIN employee_types t ON t.id = e."primaryTypeId"
      WHERE a."siteId" = $1 AND a."deletedAt" IS NULL AND a."startDate" <= $3 AND (a."endDate" IS NULL OR a."endDate" >= $2)
      ORDER BY e."firstName", e."lastName"`,
    [siteId, from, to],
  )) as { id: string; employeeNo: string; firstName: string; lastName: string; type: string }[];
  const marks = (await ds.query(
    `SELECT "employeeId", date::text AS date, status, "workedMinutes", "otMinutes", "dayFraction"
       FROM attendance WHERE "siteId" = $1 AND "deletedAt" IS NULL AND date BETWEEN $2 AND $3`,
    [siteId, from, to],
  )) as {
    employeeId: string;
    date: string;
    status: AttendanceStatus;
    workedMinutes: number | null;
    otMinutes: number;
    dayFraction: string;
  }[];
  return {
    from,
    to,
    rows: people.map((p) => {
      const mine = marks.filter((m) => m.employeeId === p.id);
      return {
        employeeId: p.id,
        employeeNo: p.employeeNo,
        employeeName: `${p.firstName} ${p.lastName}`,
        employeeType: p.type,
        days: Object.fromEntries(mine.map((m) => [m.date, m.status])),
        totals: totalsOf(mine),
      };
    }),
  };
}

/** Running sites for the attendance page picker. */
export async function runningSites(ds: DataSource) {
  const rows = (await ds.query(
    `SELECT id, "siteNo", name FROM sites WHERE "deletedAt" IS NULL AND status IN ('NOT_STARTED','IN_PROGRESS','ON_HOLD') ORDER BY "siteNo" DESC`,
  )) as { id: string; siteNo: string; name: string }[];
  return rows.map((s) => ({ value: s.id, label: `${s.siteNo} · ${s.name}` }));
}

// ---------- Checks used by other modules ----------

/** Assignments still open on/after a date (to block completing a site or marking someone as left). */
export async function openAssignmentsAfter(
  em: EntityManager,
  by: { siteId?: string; employeeId?: string },
  date: string,
): Promise<number> {
  const [{ n }] = (await em.query(
    `SELECT count(*)::int AS n FROM site_assignments
      WHERE "deletedAt" IS NULL AND ($1::uuid IS NULL OR "siteId" = $1) AND ($2::uuid IS NULL OR "employeeId" = $2)
        AND ("endDate" IS NULL OR "endDate" > $3)`,
    [by.siteId ?? null, by.employeeId ?? null, date],
  )) as [{ n: number }];
  return n;
}
