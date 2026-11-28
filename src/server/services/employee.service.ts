import 'server-only';
import { In, type DataSource, type EntityManager } from 'typeorm';
import {
  formatEmployeeNo,
  type EmployeeStatus,
  type EmploymentType,
  type Gender,
  type SkillLevel,
} from '@/lib/employees';
import { formatDate } from '@/lib/format';
import { parseNic } from '@/lib/nic';
import type { PhoneLabel } from '@/lib/phone';
import type { EmployeeData } from '@/lib/validation/employee';
import { listQuerySchema, type ListQuery, type ListResult } from '@/lib/validation/list-query';
import { AppError } from '@/server/auth/errors';
import { Employee, EmployeePhone, EmployeeType } from '@/server/entities';
import { diff, getEntityHistory, recordAudit, type HistoryEntry } from './audit.service';

export type { HistoryEntry } from './audit.service';
import { assertFilesExist } from './file.service';
import { listLookup } from './lookup.service';
import {
  openAssignmentsAfter,
  todayInfo,
  todayIso,
  todayStatusSql,
  type TodayInfo,
} from './workforce.service';
import { t } from '@/lib/strings/en';
import { EMPLOYEE_TYPES } from './lookups';
import { applyPaging, applySorting, filterValues, likePattern } from './list-helpers';
import type { Actor } from './types';

// ---------- Shapes sent to the UI ----------

export interface EmployeeRow {
  id: string;
  today: TodayInfo | null;
  employeeNo: string;
  firstName: string;
  lastName: string;
  callingName: string | null;
  nic: string;
  typeName: string;
  employmentType: EmploymentType;
  skillLevel: SkillLevel;
  status: EmployeeStatus;
  doNotRehire: boolean;
  city: string;
  district: string;
  province: string;
  primaryPhone: string | null;
  photoFileId: string | null;
  joinDate: string;
}

export interface EmployeePhoneDto {
  number: string;
  label: PhoneLabel;
  isPrimary: boolean;
}

export interface EmployeeDetail extends Omit<EmployeeRow, 'typeName' | 'primaryPhone'> {
  nameWithInitials: string | null;
  dateOfBirth: string;
  gender: Gender;
  primaryTypeId: string;
  primaryTypeName: string;
  skills: { id: string; name: string }[];
  payRate: string;
  otHourlyRate: string | null;
  leftDate: string | null;
  doNotRehireReason: string | null;
  addressLine: string;
  phones: EmployeePhoneDto[];
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  emergencyContactRelationship: string | null;
  bankName: string | null;
  bankBranch: string | null;
  bankAccountNo: string | null;
  nicFrontFileId: string | null;
  nicBackFileId: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeTypeRow {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  employeeCount: number;
}

const sortedPhones = (phones: EmployeePhone[] = []) =>
  [...phones].sort(
    (a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.sortOrder - b.sortOrder,
  );

function toRow(e: Employee): EmployeeRow {
  return {
    today: null,
    id: e.id,
    employeeNo: e.employeeNo,
    firstName: e.firstName,
    lastName: e.lastName,
    callingName: e.callingName,
    nic: e.nic,
    typeName: e.primaryType?.name ?? '',
    employmentType: e.employmentType,
    skillLevel: e.skillLevel,
    status: e.status,
    doNotRehire: e.doNotRehire,
    city: e.city,
    district: e.district,
    province: e.province,
    primaryPhone: sortedPhones(e.phones)[0]?.number ?? null,
    photoFileId: e.photoFileId,
    joinDate: e.joinDate,
  };
}

function toDetail(e: Employee): EmployeeDetail {
  const { typeName: _t, primaryPhone: _p, ...row } = toRow(e);
  return {
    ...row,
    nameWithInitials: e.nameWithInitials,
    dateOfBirth: e.dateOfBirth,
    gender: e.gender,
    primaryTypeId: e.primaryTypeId,
    primaryTypeName: e.primaryType?.name ?? '',
    skills: (e.skills ?? [])
      .map((s) => ({ id: s.id, name: s.name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    payRate: e.payRate,
    otHourlyRate: e.otHourlyRate,
    leftDate: e.leftDate,
    doNotRehireReason: e.doNotRehireReason,
    addressLine: e.addressLine,
    phones: sortedPhones(e.phones).map((p) => ({
      number: p.number,
      label: p.label,
      isPrimary: p.isPrimary,
    })),
    emergencyContactName: e.emergencyContactName,
    emergencyContactPhone: e.emergencyContactPhone,
    emergencyContactRelationship: e.emergencyContactRelationship,
    bankName: e.bankName,
    bankBranch: e.bankBranch,
    bankAccountNo: e.bankAccountNo,
    nicFrontFileId: e.nicFrontFileId,
    nicBackFileId: e.nicBackFileId,
    notes: e.notes,
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
  };
}

/** A flat, readable snapshot for the audit log. */
function snapshot(e: Employee): Record<string, unknown> {
  const d = toDetail(e);
  return {
    ...d,
    skills: d.skills.map((s) => s.name).join(', '),
    phones: d.phones
      .map((p) => `${p.number} (${p.label}${p.isPrimary ? ', main' : ''})`)
      .join('; '),
    primaryTypeId: undefined,
    createdAt: undefined,
    updatedAt: undefined,
  };
}

// ---------- Queries ----------

const SORTABLE: Record<string, string> = {
  employeeNo: 'e.employeeNo',
  firstName: 'e.firstName',
  typeName: 'pt.name',
  employmentType: 'e.employmentType',
  city: 'e.city',
  status: 'e.status',
  joinDate: 'e.joinDate',
};

export async function listEmployees(
  ds: DataSource,
  raw: ListQuery,
): Promise<ListResult<EmployeeRow>> {
  const q = listQuerySchema.parse(raw);
  const qb = ds
    .getRepository(Employee)
    .createQueryBuilder('e')
    .leftJoinAndSelect('e.primaryType', 'pt')
    .leftJoinAndSelect('e.phones', 'ph');

  if (q.globalFilter) {
    const digits = q.globalFilter.replace(/\D/g, '');
    const params: Record<string, string> = { s: likePattern(q.globalFilter) };
    let phoneClause = '';
    if (digits.length >= 4) {
      // Match phone numbers however they were typed (077…, +9477…).
      params.p = likePattern(digits.replace(/^0/, ''));
      phoneClause =
        ' OR EXISTS (SELECT 1 FROM employee_phones x WHERE x."employeeId" = e.id AND x.number LIKE :p)';
    }
    qb.andWhere(
      `(e.employeeNo ILIKE :s OR e.firstName ILIKE :s OR e.lastName ILIKE :s OR e.callingName ILIKE :s
        OR (e.firstName || ' ' || e.lastName) ILIKE :s OR e.nic ILIKE :s${phoneClause})`,
      params,
    );
  }

  const inFilter = (id: string, column: string) => {
    const values = filterValues(q, id);
    if (values.length) qb.andWhere(`${column} IN (:...${id})`, { [id]: values });
  };
  inFilter('status', 'e.status');
  inFilter('primaryTypeId', 'e.primaryTypeId');
  inFilter('employmentType', 'e.employmentType');
  inFilter('skillLevel', 'e.skillLevel');
  inFilter('province', 'e.province');
  inFilter('district', 'e.district');
  inFilter('city', 'e.city');

  const todays = filterValues(q, 'today');
  if (todays.length) qb.andWhere(todayStatusSql(todays), { today: todayIso() });

  applySorting(qb, q.sorting, SORTABLE, { column: 'e.employeeNo', desc: true });
  applyPaging(qb, q);
  const [rows, total] = await qb.getManyAndCount();
  const infos = await todayInfo(
    ds,
    rows.map((r) => r.id),
  );
  return { rows: rows.map((r) => ({ ...toRow(r), today: infos.get(r.id) ?? null })), total };
}

async function loadEmployee(em: EntityManager, id: string): Promise<Employee> {
  const e = await em.getRepository(Employee).findOne({
    where: { id },
    relations: { primaryType: true, skills: true, phones: true },
  });
  if (!e) throw new AppError('Employee not found.');
  return e;
}

export async function getEmployee(ds: DataSource, id: string): Promise<EmployeeDetail | null> {
  try {
    return toDetail(await loadEmployee(ds.manager, id));
  } catch (err) {
    if (err instanceof AppError) return null;
    throw err;
  }
}

export { listKnownCities } from './places.service';

export function getEmployeeHistory(ds: DataSource, id: string): Promise<HistoryEntry[]> {
  return getEntityHistory(ds, 'Employee', id);
}

// ---------- Commands ----------

async function resolveTypes(em: EntityManager, input: EmployeeData, current?: Employee) {
  const ids = [input.primaryTypeId, ...input.skillIds];
  const types = await em.getRepository(EmployeeType).find({ where: { id: In(ids) } });
  const byId = new Map(types.map((t) => [t.id, t]));
  const primary = byId.get(input.primaryTypeId);
  // An archived type may stay on a record that already has it, but cannot be newly chosen.
  const allowed = (t: EmployeeType | undefined, wasUsed: boolean) => !!t && (t.isActive || wasUsed);
  if (!allowed(primary, current?.primaryTypeId === input.primaryTypeId)) {
    throw new AppError('Please fix the highlighted fields.', {
      primaryTypeId: ['Choose an active employee type'],
    });
  }
  const currentSkillIds = new Set((current?.skills ?? []).map((s) => s.id));
  const skills = input.skillIds.map((id) => byId.get(id));
  if (skills.some((t, i) => !allowed(t, currentSkillIds.has(input.skillIds[i]!)))) {
    throw new AppError('Please fix the highlighted fields.', {
      skillIds: ['Remove archived or unknown skills'],
    });
  }
  return { primary: primary!, skills: skills as EmployeeType[] };
}

async function assertNicFree(em: EntityManager, nic: string, exceptId?: string): Promise<void> {
  const qb = em.getRepository(Employee).createQueryBuilder('e').where('e.nic = :nic', { nic });
  if (exceptId) qb.andWhere('e.id <> :exceptId', { exceptId });
  const clash = await qb.getOne();
  if (clash) {
    throw new AppError('Please fix the highlighted fields.', {
      nic: [
        `This NIC already belongs to ${clash.employeeNo} (${clash.firstName} ${clash.lastName})`,
      ],
    });
  }
}

function applyInput(
  e: Employee,
  input: EmployeeData,
  types: { primary: EmployeeType; skills: EmployeeType[] },
) {
  const nic = parseNic(input.nic)!; // validated by the schema
  Object.assign(e, {
    firstName: input.firstName,
    lastName: input.lastName,
    nameWithInitials: input.nameWithInitials,
    callingName: input.callingName,
    nic: nic.nic,
    // Birth date and gender always come from the NIC, so they can never disagree with it.
    dateOfBirth: nic.dateOfBirth,
    gender: nic.gender,
    primaryTypeId: types.primary.id,
    primaryType: types.primary,
    skills: types.skills,
    skillLevel: input.skillLevel,
    employmentType: input.employmentType,
    payRate: input.payRate,
    otHourlyRate: input.otHourlyRate,
    joinDate: input.joinDate,
    leftDate: input.leftDate,
    status: input.status,
    doNotRehire: input.doNotRehire,
    doNotRehireReason: input.doNotRehire ? input.doNotRehireReason : null,
    addressLine: input.addressLine,
    city: input.city,
    district: input.district,
    province: input.province,
    emergencyContactName: input.emergencyContactName,
    emergencyContactPhone: input.emergencyContactPhone,
    emergencyContactRelationship: input.emergencyContactRelationship,
    bankName: input.bankName,
    bankBranch: input.bankBranch,
    bankAccountNo: input.bankAccountNo,
    photoFileId: input.photoFileId,
    nicFrontFileId: input.nicFrontFileId,
    nicBackFileId: input.nicBackFileId,
    notes: input.notes,
  });
}

function buildPhones(input: EmployeeData): EmployeePhone[] {
  return input.phones.map((p, i) => Object.assign(new EmployeePhone(), { ...p, sortOrder: i }));
}

function fileRefs(input: EmployeeData) {
  return [
    { id: input.photoFileId, purpose: 'EMPLOYEE_PHOTO' as const, field: 'photoFileId' },
    { id: input.nicFrontFileId, purpose: 'EMPLOYEE_NIC' as const, field: 'nicFrontFileId' },
    { id: input.nicBackFileId, purpose: 'EMPLOYEE_NIC' as const, field: 'nicBackFileId' },
  ];
}

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code: unknown }).code === '23505'
  );
}

export async function createEmployee(
  ds: DataSource,
  input: EmployeeData,
  actor: Actor,
): Promise<{ id: string; employeeNo: string }> {
  await assertFilesExist(ds, fileRefs(input));
  try {
    return await ds.transaction(async (em) => {
      await assertNicFree(em, parseNic(input.nic)!.nic);
      const types = await resolveTypes(em, input);
      const [{ n }] = (await em.query(`SELECT nextval('employee_no_seq')::int AS n`)) as [
        { n: number },
      ];
      const e = em
        .getRepository(Employee)
        .create({ employeeNo: formatEmployeeNo(n), createdBy: actor.id, updatedBy: actor.id });
      applyInput(e, input, types);
      e.phones = buildPhones(input);
      await em.getRepository(Employee).save(e);
      await recordAudit(em, actor, {
        entityType: 'Employee',
        entityId: e.id,
        action: 'CREATE',
        newValue: snapshot(e),
      });
      return { id: e.id, employeeNo: e.employeeNo };
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new AppError('Please fix the highlighted fields.', {
        nic: ['This NIC is already registered'],
      });
    }
    throw err;
  }
}

export async function updateEmployee(
  ds: DataSource,
  id: string,
  input: EmployeeData,
  actor: Actor,
): Promise<void> {
  await assertFilesExist(ds, fileRefs(input));
  try {
    await ds.transaction(async (em) => {
      await em.query(`SELECT 1 FROM employees WHERE id = $1 FOR UPDATE`, [id]);
      const e = await loadEmployee(em, id);
      const before = snapshot(e);
      await assertNicFree(em, parseNic(input.nic)!.nic, e.id);
      const types = await resolveTypes(em, input, e);
      if (input.status !== 'ACTIVE') {
        const until = input.leftDate ?? todayIso();
        if ((await openAssignmentsAfter(em, { employeeId: e.id }, until)) > 0) {
          throw new AppError('Please fix the highlighted fields.', {
            status: [t.workforce.errors.openForEmployee],
          });
        }
      }
      const [{ first }] = (await em.query(
        `SELECT min("startDate")::text AS first FROM site_assignments WHERE "employeeId" = $1 AND "deletedAt" IS NULL`,
        [e.id],
      )) as [{ first: string | null }];
      if (first && input.joinDate > first) {
        throw new AppError('Please fix the highlighted fields.', {
          joinDate: [t.employees.errors.joinAfterAssignment(formatDate(first))],
        });
      }
      applyInput(e, input, types);
      e.updatedBy = actor.id;
      // Replace the phone list.
      await em.getRepository(EmployeePhone).delete({ employeeId: e.id });
      e.phones = buildPhones(input).map((p) => Object.assign(p, { employeeId: e.id }));
      await em.getRepository(Employee).save(e);
      const d = diff(before, snapshot(e));
      if (d)
        await recordAudit(em, actor, {
          entityType: 'Employee',
          entityId: e.id,
          action: 'UPDATE',
          ...d,
        });
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new AppError('Please fix the highlighted fields.', {
        nic: ['This NIC is already registered'],
      });
    }
    throw err;
  }
}

/**
 * Employees linked to work (site supervisor now; attendance, assignments and payments in
 * later steps) cannot be deleted — they should be marked "Left" instead.
 */
export async function employeeHasHistory(em: EntityManager, id: string): Promise<boolean> {
  const [{ n }] = (await em.query(
    `SELECT ((SELECT count(*) FROM sites WHERE "supervisorId" = $1)
           + (SELECT count(*) FROM machine_movements WHERE "movedByEmployeeId" = $1)
           + (SELECT count(*) FROM site_assignments WHERE "employeeId" = $1)
           + (SELECT count(*) FROM pay_run_lines WHERE "employeeId" = $1)
           + (SELECT count(*) FROM employee_advances WHERE "employeeId" = $1)
           + (SELECT count(*) FROM users WHERE "employeeId" = $1 AND "deletedAt" IS NULL))::int AS n`,
    [id],
  )) as [{ n: number }];
  return n > 0;
}

export async function deleteEmployee(ds: DataSource, id: string, actor: Actor): Promise<void> {
  await ds.transaction(async (em) => {
    const e = await loadEmployee(em, id);
    if (await employeeHasHistory(em, id)) {
      throw new AppError(
        'This employee is linked to sites or work history. Mark them as "Left" instead of deleting.',
      );
    }
    await em.getRepository(Employee).softDelete(e.id);
    await recordAudit(em, actor, {
      entityType: 'Employee',
      entityId: e.id,
      action: 'DELETE',
      oldValue: snapshot(e),
    });
  });
}

// ---------- Employee types ----------

/** Employee types for pickers and filters (archived ones included unless activeOnly). */
export async function listEmployeeTypes(
  ds: DataSource,
  opts: { activeOnly?: boolean } = {},
): Promise<EmployeeTypeRow[]> {
  const rows = await listLookup(ds, EMPLOYEE_TYPES, opts);
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    isActive: r.isActive,
    employeeCount: r.useCount,
  }));
}
