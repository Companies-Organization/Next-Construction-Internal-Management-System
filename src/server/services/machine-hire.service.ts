import 'server-only';
import Decimal from 'decimal.js';
import type { DataSource, EntityManager } from 'typeorm';
import { formatDate } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import {
  canChangeDay,
  daysUsed,
  formatHireNo,
  hireCharge,
  isHireEditable,
  paidUpTo,
  SUPERVISOR_DAY_WINDOW,
  type DayRefusal,
  type HireRateType,
} from '@/lib/machine-hire';
import { cmpMoney, money, subMoney } from '@/lib/site-money';
import { addDays, colomboToday } from '@/lib/site-plan';
import type { PaymentMethod, PaymentStatus } from '@/lib/sites';
import { t } from '@/lib/strings/en';
import type {
  FinalTotalInput,
  HireDayData,
  HireData,
  ReturnedInput,
  UpdateHireData,
} from '@/lib/validation/machine-hire';
import type { ParsedListQuery } from '@/lib/validation/list-query';
import { AppError } from '@/server/auth/errors';
import { MachineHire, MachineHireDay } from '@/server/entities';
import { diff, getEntityHistory, recordAudit, type HistoryEntry } from './audit.service';
import { assertFilesExist } from './file.service';
import { filterValues, likePattern } from './list-helpers';
import { hireChargeSql, hireDaysSql, hirePaidSql } from './machine-hire.sql';
import { lockSupplier, nextNo } from './supplier.service';
import { assertCanWorkOnSite } from './site-work.service';
import type { Actor } from './types';

const H = t.machineHires;
const FIX = 'Please fix the highlighted fields.';
type Db = DataSource | EntityManager;

// ---------- Shapes ----------

export interface HireRow {
  id: string;
  hireNo: string;
  supplierId: string;
  supplierNo: string;
  supplierName: string;
  siteId: string;
  siteNo: string;
  siteName: string;
  machineDescription: string;
  replaces: string | null;
  fromDate: string;
  returnedOn: string | null;
  rateType: HireRateType;
  rate: string;
  daysUsed: number;
  charge: string;
  paid: string;
  owed: string;
  status: PaymentStatus;
}

export interface HireDayRow {
  id: string;
  date: string;
  hours: string | null;
  note: string | null;
  /** Covered by a payment: cannot be changed. */
  locked: boolean;
}

export interface HireDetail extends HireRow {
  totalOverride: string | null;
  replacesMachineId: string | null;
  billNo: string | null;
  billFileId: string | null;
  notes: string | null;
  editable: boolean;
  lockedThrough: string | null;
  days: HireDayRow[];
  payments: {
    paymentId: string;
    paymentNo: string;
    paymentDate: string;
    method: PaymentMethod;
    amount: string;
    status: PaymentStatus;
  }[];
  voidReason: string | null;
  voidedByName: string | null;
  voidedAt: string | null;
  createdAt: string;
}

/** The day sheet of one per-day hire. Without money for a supervisor. */
export interface DaySheet {
  hireId: string;
  hireNo: string;
  siteId: string;
  machineDescription: string;
  supplierName: string;
  fromDate: string;
  returnedOn: string | null;
  today: string;
  /** The earliest day this person may tick. */
  windowFrom: string | null;
  lockedThrough: string | null;
  days: { date: string; hours: string | null; note: string | null }[];
  money: { rate: string; charge: string; paid: string } | null;
}

// ---------- Reads ----------

const HIRE_SELECT = (day: string) => `
  SELECT h.id, h."hireNo", h."supplierId", su."supplierNo", su.name AS "supplierName", h."siteId",
         si."siteNo", si.name AS "siteName", h."machineDescription",
         CASE WHEN rm.id IS NULL THEN NULL ELSE rm."machineNo" || ' ' || rm.name END AS replaces,
         h."fromDate"::text AS "fromDate", h."returnedOn"::text AS "returnedOn", h."rateType",
         h.rate::text AS rate, h.status, ${hireDaysSql('h')}::int AS "daysTicked",
         (${hireChargeSql('h', day)})::text AS charge, (${hirePaidSql('h')})::text AS paid
    FROM machine_hires h
    JOIN suppliers su ON su.id = h."supplierId"
    JOIN sites si ON si.id = h."siteId"
    LEFT JOIN machines rm ON rm.id = h."replacesMachineId"`;

type RawHire = Omit<HireRow, 'daysUsed' | 'owed'> & { daysTicked: number };

const m2 = (v: string | number | null | undefined) => money(new Decimal(v ?? 0));

function toHireRow(r: RawHire, day: string): HireRow {
  const { daysTicked, ...rest } = r;
  // A voided hire no longer costs anything.
  const charge = r.status === 'VOIDED' ? '0.00' : m2(r.charge);
  const paid = m2(r.paid);
  return {
    ...rest,
    rate: m2(r.rate),
    charge,
    paid,
    daysUsed: daysUsed(
      {
        rateType: r.rateType,
        rate: r.rate,
        fromDate: r.fromDate,
        returnedOn: r.returnedOn,
        totalOverride: null,
        daysTicked,
      },
      day,
    ),
    owed: r.status === 'VOIDED' ? '0.00' : subMoney(charge, paid),
  };
}

const HIRE_SORT: Record<string, string> = {
  fromDate: '"fromDate"',
  hireNo: '"hireNo"',
  charge: `(CASE WHEN status = 'VOIDED' THEN 0 ELSE charge::numeric END)`,
  owed: `(CASE WHEN status = 'VOIDED' THEN 0 ELSE charge::numeric - paid::numeric END)`,
};

/** The Rented tab: every hire, with what it cost so far, what was paid and what is owed. */
export async function listHires(
  ds: Db,
  q: ParsedListQuery,
  day: string = colomboToday(),
): Promise<{ rows: HireRow[]; total: number }> {
  const where: string[] = ['h."deletedAt" IS NULL'];
  const params: unknown[] = [];
  if (q.globalFilter) {
    params.push(likePattern(q.globalFilter));
    const n = params.length;
    where.push(
      `(h."hireNo" ILIKE $${n} OR h."machineDescription" ILIKE $${n} OR h."billNo" ILIKE $${n}
        OR su.name ILIKE $${n} OR su."supplierNo" ILIKE $${n} OR si.name ILIKE $${n} OR si."siteNo" ILIKE $${n})`,
    );
  }
  for (const [id, col] of [
    ['supplierId', 'h."supplierId"::text'],
    ['siteId', 'h."siteId"::text'],
  ] as const) {
    const v = filterValues(q, id);
    if (v.length) {
      params.push(v);
      where.push(`${col} = ANY($${params.length})`);
    }
  }
  const states = filterValues(q, 'state');
  const stateConds: string[] = [];
  if (states.includes('OPEN'))
    stateConds.push(`(h.status = 'RECORDED' AND h."returnedOn" IS NULL)`);
  if (states.includes('RETURNED'))
    stateConds.push(`(h.status = 'RECORDED' AND h."returnedOn" IS NOT NULL)`);
  if (states.includes('VOIDED')) stateConds.push(`h.status = 'VOIDED'`);
  if (stateConds.length) where.push(`(${stateConds.join(' OR ')})`);

  const inner = `${HIRE_SELECT(day)} WHERE ${where.join(' AND ')}`;
  const order =
    q.sorting
      .filter((x) => HIRE_SORT[x.id])
      .map((x) => `${HIRE_SORT[x.id]} ${x.desc ? 'DESC' : 'ASC'}`)
      .join(', ') || '"fromDate" DESC, "hireNo" DESC';
  const [{ total }] = (await ds.query(
    `SELECT COUNT(*)::int AS total FROM (${inner}) x`,
    params,
  )) as [{ total: number }];
  const rows = (await ds.query(
    `SELECT * FROM (${inner}) x ORDER BY ${order} LIMIT ${q.pageSize} OFFSET ${q.pageIndex * q.pageSize}`,
    params,
  )) as RawHire[];
  return { rows: rows.map((r) => toHireRow(r, day)), total };
}

async function hireRows(db: Db, whereSql: string, params: unknown[], day: string) {
  const rows = (await db.query(
    `${HIRE_SELECT(day)} WHERE h."deletedAt" IS NULL AND ${whereSql}
      ORDER BY (h."returnedOn" IS NULL) DESC, h."fromDate" DESC, h."hireNo" DESC`,
    params,
  )) as RawHire[];
  return rows.map((r) => toHireRow(r, day));
}

/** A supplier's hires, newest first (open ones on top). */
export const supplierHires = (db: Db, supplierId: string, day: string = colomboToday()) =>
  hireRows(db, `h."supplierId" = $1`, [supplierId], day);

/** A site's hires: the overview card and the report. */
export const siteHires = (db: Db, siteId: string, day: string = colomboToday()) =>
  hireRows(db, `h."siteId" = $1`, [siteId], day);

/** Recorded hires on a site that are still there (a monthly hire keeps growing until Returned). */
export async function countOpenHiresAtSite(db: Db, siteId: string): Promise<number> {
  const [row] = (await db.query(
    `SELECT count(*)::int AS n FROM machine_hires
      WHERE "siteId" = $1 AND status = 'RECORDED' AND "returnedOn" IS NULL AND "deletedAt" IS NULL`,
    [siteId],
  )) as { n: number }[];
  return row?.n ?? 0;
}

export function getHireHistory(ds: DataSource, id: string): Promise<HistoryEntry[]> {
  return getEntityHistory(ds, 'MachineHire', id);
}

async function tickedDays(db: Db, hireId: string) {
  return (await db.query(
    `SELECT id, date::text AS date, hours::text AS hours, note FROM machine_hire_days
      WHERE "hireId" = $1 AND "deletedAt" IS NULL ORDER BY date`,
    [hireId],
  )) as { id: string; date: string; hours: string | null; note: string | null }[];
}

export async function getHire(
  ds: DataSource,
  id: string,
  day: string = colomboToday(),
): Promise<HireDetail | null> {
  const [row] = (await ds.query(`${HIRE_SELECT(day)} WHERE h.id = $1 AND h."deletedAt" IS NULL`, [
    id,
  ])) as RawHire[];
  if (!row) return null;
  const h = await ds.getRepository(MachineHire).findOneOrFail({ where: { id } });
  const base = toHireRow(row, day);
  const days = await tickedDays(ds, id);
  const lockedThrough =
    h.rateType === 'PER_DAY'
      ? paidUpTo(
          days.map((d) => d.date),
          h.rate,
          base.paid,
        )
      : null;
  const payments = (await ds.query(
    `SELECT p.id AS "paymentId", p."paymentNo", p."paymentDate"::text AS "paymentDate", p.method,
            a.amount::text AS amount, p.status
       FROM supplier_payment_allocations a JOIN supplier_payments p ON p.id = a."paymentId"
      WHERE a."hireId" = $1 AND p."deletedAt" IS NULL
      ORDER BY p."paymentDate", p."paymentNo"`,
    [id],
  )) as HireDetail['payments'];
  return {
    ...base,
    totalOverride: h.totalOverride ? m2(h.totalOverride) : null,
    replacesMachineId: h.replacesMachineId,
    billNo: h.billNo,
    billFileId: h.billFileId,
    notes: h.notes,
    editable: h.status === 'RECORDED' && isHireEditable(base.paid),
    lockedThrough,
    days: days.map((d) => ({
      ...d,
      locked: lockedThrough !== null && d.date <= lockedThrough,
    })),
    payments: payments.map((p) => ({ ...p, amount: m2(p.amount) })),
    voidReason: h.voidReason,
    voidedByName: h.voidedByName,
    voidedAt: h.voidedAt?.toISOString() ?? null,
    createdAt: h.createdAt.toISOString(),
  };
}

/** Pickers for the hire form: rental companies first, sites that can take costs, own machines. */
export async function hireFormOptions(ds: DataSource) {
  const suppliers = (await ds.query(
    `SELECT s.id, s."supplierNo", s.name, (lower(ty.name) = 'machine hire') AS "isHire"
       FROM suppliers s JOIN supplier_types ty ON ty.id = s."typeId"
      WHERE s."deletedAt" IS NULL AND s.status = 'ACTIVE'
      ORDER BY (lower(ty.name) = 'machine hire') DESC, s.name`,
  )) as { id: string; supplierNo: string; name: string; isHire: boolean }[];
  const sites = (await ds.query(
    `SELECT id, "siteNo", name FROM sites
      WHERE "deletedAt" IS NULL AND status <> 'CANCELLED' ORDER BY "siteNo" DESC`,
  )) as { id: string; siteNo: string; name: string }[];
  const machines = (await ds.query(
    `SELECT id, "machineNo", name FROM machines
      WHERE "deletedAt" IS NULL AND status NOT IN ('LOST', 'DISPOSED') ORDER BY "machineNo" DESC`,
  )) as { id: string; machineNo: string; name: string }[];
  return {
    suppliers: suppliers.map((x) => ({
      value: x.id,
      label: `${x.name} · ${x.supplierNo}`,
      isHire: x.isHire,
    })),
    sites: sites.map((x) => ({ value: x.id, label: `${x.siteNo} · ${x.name}` })),
    machines: machines.map((x) => ({ value: x.id, label: `${x.machineNo} · ${x.name}` })),
  };
}
export type HireFormOptions = Awaited<ReturnType<typeof hireFormOptions>>;

/** Suppliers that have a hire (archived ones too), for the Rented list's filter. */
export async function hireFilterOptions(ds: DataSource) {
  const suppliers = (await ds.query(
    `SELECT DISTINCT su.id AS value, su.name || ' · ' || su."supplierNo" AS label, su.name
       FROM machine_hires h JOIN suppliers su ON su.id = h."supplierId"
      WHERE h."deletedAt" IS NULL ORDER BY su.name`,
  )) as { value: string; label: string }[];
  return { suppliers: suppliers.map((s) => ({ value: s.value, label: s.label })) };
}

// ---------- Locks ----------

interface LockedHire {
  hire: MachineHire;
  supplier: { id: string; supplierNo: string; name: string };
}

/** Lock order: the supplier, then the hire. Everything that changes a hire or its balance starts here. */
async function lockHire(em: EntityManager, id: string): Promise<LockedHire> {
  const [pre] = (await em.query(
    `SELECT "supplierId" FROM machine_hires WHERE id = $1 AND "deletedAt" IS NULL`,
    [id],
  )) as { supplierId: string }[];
  if (!pre) throw new AppError(H.errors.notFound);
  const supplier = await lockSupplier(em, pre.supplierId);
  await em.query(`SELECT id FROM machine_hires WHERE id = $1 FOR UPDATE`, [id]);
  const hire = await em.getRepository(MachineHire).findOneOrFail({ where: { id } });
  return { hire, supplier };
}

const paidOn = async (em: EntityManager, id: string): Promise<string> => {
  const [row] = (await em.query(
    `SELECT (${hirePaidSql('h')})::text AS paid FROM machine_hires h WHERE h.id = $1`,
    [id],
  )) as { paid: string }[];
  return m2(row?.paid);
};

async function tickedDates(em: EntityManager, id: string): Promise<string[]> {
  return (await tickedDays(em, id)).map((d) => d.date);
}

// ---------- Writes ----------

async function checkSite(
  em: EntityManager,
  siteId: string,
  errors: Record<string, string[]>,
  currentSiteId?: string,
) {
  const [site] = (await em.query(
    `SELECT id, "siteNo", name, status FROM sites WHERE id = $1 AND "deletedAt" IS NULL`,
    [siteId],
  )) as { id: string; siteNo: string; name: string; status: string }[];
  if (!site) errors.siteId = [H.errors.siteNotFound];
  else if (site.status === 'CANCELLED' && siteId !== currentSiteId)
    errors.siteId = [H.errors.siteCancelled];
  return site;
}

async function checkMachine(
  em: EntityManager,
  id: string | null,
  errors: Record<string, string[]>,
): Promise<string | null> {
  if (!id) return null;
  const [m] = (await em.query(
    `SELECT "machineNo", name FROM machines WHERE id = $1 AND "deletedAt" IS NULL`,
    [id],
  )) as { machineNo: string; name: string }[];
  if (!m) {
    errors.replacesMachineId = [H.errors.machineNotFound];
    return null;
  }
  return `${m.machineNo} ${m.name}`;
}

/** The supplier's bill number is unique across their deliveries and hires. */
async function checkBillNo(
  em: EntityManager,
  supplierId: string,
  billNo: string | null,
  errors: Record<string, string[]>,
  exceptHireId?: string,
) {
  if (!billNo) return;
  const [dup] = (await em.query(
    `SELECT no FROM (
       SELECT "deliveryNo" AS no FROM deliveries
        WHERE "supplierId" = $1 AND lower("billNo") = lower($2) AND status = 'RECORDED' AND "deletedAt" IS NULL
       UNION ALL
       SELECT "hireNo" AS no FROM machine_hires
        WHERE "supplierId" = $1 AND lower("billNo") = lower($2) AND status = 'RECORDED'
          AND "deletedAt" IS NULL AND ($3::uuid IS NULL OR id <> $3)) x LIMIT 1`,
    [supplierId, billNo, exceptHireId ?? null],
  )) as { no: string }[];
  if (dup) errors.billNo = [H.errors.billNoUsed(dup.no)];
}

const rateText = (type: HireRateType, rate: string, override: string | null): string => {
  const kind = (H.rateTypes[type] ?? type).toLowerCase();
  return override ? `${formatLkr(override)} (${kind})` : `${formatLkr(rate)} ${kind}`;
};

export async function createHire(
  ds: DataSource,
  input: HireData,
  actor: Actor,
): Promise<{ id: string; hireNo: string }> {
  if (input.billFileId)
    await assertFilesExist(ds, [
      { id: input.billFileId, purpose: 'SUPPLIER_BILL', field: 'billFileId' },
    ]);
  return ds.transaction(async (em) => {
    const supplier = await lockSupplier(em, input.supplierId);
    const errors: Record<string, string[]> = {};
    if (supplier.status !== 'ACTIVE') errors.supplierId = [H.errors.supplierInactive];
    const site = await checkSite(em, input.siteId, errors);
    const replaces = await checkMachine(em, input.replacesMachineId, errors);
    await checkBillNo(em, input.supplierId, input.billNo, errors);
    if (Object.keys(errors).length) throw new AppError(FIX, errors);

    const repo = em.getRepository(MachineHire);
    const h = repo.create({
      hireNo: formatHireNo(await nextNo(em, 'machine_hire_no_seq')),
      supplierId: input.supplierId,
      siteId: input.siteId,
      replacesMachineId: input.replacesMachineId,
      machineDescription: input.machineDescription,
      fromDate: input.fromDate,
      returnedOn: null,
      rateType: input.rateType,
      rate: input.rate,
      totalOverride: input.totalOverride,
      billNo: input.billNo,
      billFileId: input.billFileId,
      notes: input.notes,
      status: 'RECORDED',
      createdBy: actor.id,
      updatedBy: actor.id,
    });
    await repo.save(h);
    const summary = `${h.hireNo} — ${h.machineDescription}, ${rateText(h.rateType, h.rate, h.totalOverride)} from ${formatDate(h.fromDate)}`;
    await recordAudit(em, actor, {
      entityType: 'MachineHire',
      entityId: h.id,
      action: 'CREATE',
      newValue: {
        hireNo: h.hireNo,
        supplier: `${supplier.supplierNo} ${supplier.name}`,
        site: site!.siteNo,
        machine: h.machineDescription,
        replaces,
        from: h.fromDate,
        rate: rateText(h.rateType, h.rate, h.totalOverride),
        billNo: h.billNo,
      },
    });
    await recordAudit(em, actor, {
      entityType: 'Supplier',
      entityId: supplier.id,
      action: 'UPDATE',
      newValue: { hireRecorded: `${summary} on ${site!.siteNo}` },
    });
    await recordAudit(em, actor, {
      entityType: 'Site',
      entityId: site!.id,
      action: 'UPDATE',
      newValue: { machineHired: `${summary} from ${supplier.name}` },
    });
    return { id: h.id, hireNo: h.hireNo };
  });
}

function snapshot(h: MachineHire, site: string, replaces: string | null): Record<string, unknown> {
  return {
    site,
    machine: h.machineDescription,
    replaces,
    from: h.fromDate,
    rate: rateText(h.rateType, h.rate, h.totalOverride),
    billNo: h.billNo,
    notes: h.notes,
  };
}

async function siteNoOf(em: EntityManager, id: string): Promise<string> {
  const [s] = (await em.query(`SELECT "siteNo" FROM sites WHERE id = $1`, [id])) as {
    siteNo: string;
  }[];
  return s?.siteNo ?? '';
}

async function machineLabel(em: EntityManager, id: string | null): Promise<string | null> {
  if (!id) return null;
  const [m] = (await em.query(`SELECT "machineNo", name FROM machines WHERE id = $1`, [id])) as {
    machineNo: string;
    name: string;
  }[];
  return m ? `${m.machineNo} ${m.name}` : null;
}

/** Edit a hire. Only until anything is paid against it; after that void the payments or the hire. */
export async function updateHire(
  ds: DataSource,
  input: UpdateHireData,
  actor: Actor,
): Promise<void> {
  if (input.billFileId)
    await assertFilesExist(ds, [
      { id: input.billFileId, purpose: 'SUPPLIER_BILL', field: 'billFileId' },
    ]);
  await ds.transaction(async (em) => {
    const { hire: h } = await lockHire(em, input.id);
    if (h.status === 'VOIDED') throw new AppError(H.errors.alreadyVoided);
    if (!isHireEditable(await paidOn(em, h.id))) throw new AppError(H.errors.editLocked);
    const errors: Record<string, string[]> = {};
    const site = await checkSite(em, input.siteId, errors, h.siteId);
    const replaces = await checkMachine(em, input.replacesMachineId, errors);
    await checkBillNo(em, h.supplierId, input.billNo, errors, h.id);
    const days = await tickedDates(em, h.id);
    if (days.length) {
      if (input.fromDate > days[0]!)
        errors.fromDate = [H.errors.startAfterFirstDay(formatDate(days[0]!))];
      if (input.rateType !== 'PER_DAY') errors.rateType = [H.errors.rateTypeHasDays];
    }
    if (h.returnedOn && input.fromDate > h.returnedOn)
      errors.fromDate = [H.errors.startAfterReturned(formatDate(h.returnedOn))];
    if (Object.keys(errors).length) throw new AppError(FIX, errors);

    const before = snapshot(
      h,
      await siteNoOf(em, h.siteId),
      await machineLabel(em, h.replacesMachineId),
    );
    Object.assign(h, {
      siteId: input.siteId,
      replacesMachineId: input.replacesMachineId,
      machineDescription: input.machineDescription,
      fromDate: input.fromDate,
      rateType: input.rateType,
      rate: input.rate,
      totalOverride: input.totalOverride,
      billNo: input.billNo,
      billFileId: input.billFileId,
      notes: input.notes,
      updatedBy: actor.id,
    });
    await em.getRepository(MachineHire).save(h);
    const d = diff(before, snapshot(h, site!.siteNo, replaces));
    if (d)
      await recordAudit(em, actor, {
        entityType: 'MachineHire',
        entityId: h.id,
        action: 'UPDATE',
        ...d,
      });
  });
}

/** After payments, a monthly hire's total can still be set to the final bill (never below paid). */
export async function setHireFinalTotal(
  ds: DataSource,
  input: FinalTotalInput & { totalOverride: string },
  actor: Actor,
): Promise<void> {
  await ds.transaction(async (em) => {
    const { hire: h } = await lockHire(em, input.id);
    if (h.status === 'VOIDED') throw new AppError(H.errors.alreadyVoided);
    if (h.rateType !== 'PER_MONTH') throw new AppError(H.errors.totalNotMonthly);
    const total = m2(input.totalOverride);
    const paid = await paidOn(em, h.id);
    if (cmpMoney(total, paid) < 0)
      throw new AppError(FIX, { totalOverride: [H.errors.belowPaid(formatLkr(paid))] });
    const before = h.totalOverride;
    h.totalOverride = total;
    h.updatedBy = actor.id;
    await em.getRepository(MachineHire).save(h);
    await recordAudit(em, actor, {
      entityType: 'MachineHire',
      entityId: h.id,
      action: 'UPDATE',
      oldValue: { total: before ? formatLkr(before) : null },
      newValue: { total: formatLkr(total) },
    });
  });
}

export async function voidHire(
  ds: DataSource,
  id: string,
  reason: string,
  actor: Actor,
): Promise<void> {
  await ds.transaction(async (em) => {
    const { hire: h, supplier } = await lockHire(em, id);
    if (h.status === 'VOIDED') throw new AppError(H.errors.alreadyVoided);
    const [{ n }] = (await em.query(
      `SELECT count(*)::int AS n FROM supplier_payment_allocations a JOIN supplier_payments p ON p.id = a."paymentId"
        WHERE a."hireId" = $1 AND p.status = 'RECORDED' AND p."deletedAt" IS NULL`,
      [id],
    )) as [{ n: number }];
    if (n > 0) throw new AppError(H.errors.hasPayments);
    await em.getRepository(MachineHire).update(id, {
      status: 'VOIDED',
      voidedAt: new Date(),
      voidedByName: actor.fullName,
      voidReason: reason,
      updatedBy: actor.id,
    });
    const text = `${h.hireNo} — ${h.machineDescription}: ${reason}`;
    await recordAudit(em, actor, {
      entityType: 'MachineHire',
      entityId: id,
      action: 'VOID',
      oldValue: { status: 'RECORDED' },
      newValue: { status: 'VOIDED', reason },
    });
    await recordAudit(em, actor, {
      entityType: 'Supplier',
      entityId: supplier.id,
      action: 'UPDATE',
      newValue: { hireVoided: text },
    });
    await recordAudit(em, actor, {
      entityType: 'Site',
      entityId: h.siteId,
      action: 'UPDATE',
      newValue: { hireVoided: text },
    });
  });
}

/** The machine is back with its owner: no more days, and a monthly hire stops growing. */
export async function markHireReturned(
  ds: DataSource,
  input: ReturnedInput,
  actor: Actor,
  day: string = colomboToday(),
): Promise<void> {
  await ds.transaction(async (em) => {
    const { hire: h } = await lockHire(em, input.id);
    if (h.status === 'VOIDED') throw new AppError(H.errors.alreadyVoided);
    if (h.returnedOn) throw new AppError(H.errors.alreadyReturned);
    const errors: Record<string, string[]> = {};
    const days = await tickedDates(em, h.id);
    if (input.returnedOn < h.fromDate)
      errors.returnedOn = [H.errors.returnedBeforeStart(formatDate(h.fromDate))];
    else if (input.returnedOn > day) errors.returnedOn = [H.errors.returnedFuture];
    else if (days.length && input.returnedOn < days[days.length - 1]!)
      errors.returnedOn = [H.errors.returnedBeforeLastDay(formatDate(days[days.length - 1]!))];
    else {
      const charge = hireCharge(
        {
          rateType: h.rateType,
          rate: h.rate,
          fromDate: h.fromDate,
          returnedOn: input.returnedOn,
          totalOverride: h.totalOverride,
          daysTicked: days.length,
        },
        day,
      );
      const paid = await paidOn(em, h.id);
      if (cmpMoney(charge, paid) < 0) errors.returnedOn = [H.errors.belowPaid(formatLkr(paid))];
    }
    if (Object.keys(errors).length) throw new AppError(FIX, errors);
    h.returnedOn = input.returnedOn;
    h.updatedBy = actor.id;
    await em.getRepository(MachineHire).save(h);
    await recordAudit(em, actor, {
      entityType: 'MachineHire',
      entityId: h.id,
      action: 'UPDATE',
      oldValue: { returnedOn: null },
      newValue: { returnedOn: input.returnedOn },
    });
  });
}

export async function undoHireReturned(ds: DataSource, id: string, actor: Actor): Promise<void> {
  await ds.transaction(async (em) => {
    const { hire: h } = await lockHire(em, id);
    if (h.status === 'VOIDED') throw new AppError(H.errors.alreadyVoided);
    if (!h.returnedOn) throw new AppError(H.errors.notReturned);
    const before = h.returnedOn;
    h.returnedOn = null;
    h.updatedBy = actor.id;
    await em.getRepository(MachineHire).save(h);
    await recordAudit(em, actor, {
      entityType: 'MachineHire',
      entityId: h.id,
      action: 'UPDATE',
      oldValue: { returnedOn: before },
      newValue: { returnedOn: null },
    });
  });
}

const REFUSALS: Record<DayRefusal, (lockedThrough: string | null) => string> = {
  beforeStart: () => H.errors.dayBeforeStart,
  afterReturned: () => H.errors.dayAfterReturned,
  future: () => H.errors.dayFuture,
  locked: (d) => H.errors.dayLocked(d ? formatDate(d) : ''),
  outsideWindow: () => H.errors.dayOutsideWindow(SUPERVISOR_DAY_WINDOW),
};

/**
 * Tick or untick one day of a per-day hire. The admin may change any day; a site supervisor only
 * on the sites they supervise, and only today and the 6 days before. Days covered by a payment
 * are locked for everyone.
 */
export async function setHireDay(
  ds: DataSource,
  input: HireDayData,
  actor: Actor,
  day: string = colomboToday(),
): Promise<void> {
  await ds.transaction(async (em) => {
    const [pre] = (await em.query(
      `SELECT "siteId" FROM machine_hires WHERE id = $1 AND "deletedAt" IS NULL`,
      [input.hireId],
    )) as { siteId: string }[];
    if (!pre) throw new AppError(H.errors.notFound);
    await assertCanWorkOnSite(em, actor, pre.siteId);

    const { hire: h } = await lockHire(em, input.hireId);
    // The hire's site may have been changed while we waited for the lock: check it again.
    await assertCanWorkOnSite(em, actor, h.siteId);
    if (h.status === 'VOIDED') throw new AppError(H.errors.alreadyVoided);
    if (h.rateType !== 'PER_DAY') throw new AppError(H.errors.notPerDay);
    const [site] = (await em.query(`SELECT status FROM sites WHERE id = $1`, [h.siteId])) as {
      status: string;
    }[];
    if (site?.status === 'CANCELLED') throw new AppError(H.errors.siteCancelled);

    const days = await tickedDays(em, h.id);
    const paid = await paidOn(em, h.id);
    const lockedThrough = paidUpTo(
      days.map((d) => d.date),
      h.rate,
      paid,
    );
    const verdict = canChangeDay({
      date: input.date,
      fromDate: h.fromDate,
      returnedOn: h.returnedOn,
      today: day,
      lockedThrough,
      isAdmin: actor.role === 'ADMIN',
    });
    if (!verdict.ok) throw new AppError(FIX, { date: [REFUSALS[verdict.reason](lockedThrough)] });

    const repo = em.getRepository(MachineHireDay);
    const existing = await repo.findOne({ where: { hireId: h.id, date: input.date } });
    const dateText = formatDate(input.date);
    if (input.worked) {
      if (existing) {
        existing.hours = input.hours;
        existing.note = input.note;
        existing.updatedBy = actor.id;
        await repo.save(existing);
      } else {
        await repo.save(
          repo.create({
            hireId: h.id,
            date: input.date,
            hours: input.hours,
            note: input.note,
            createdBy: actor.id,
            updatedBy: actor.id,
          }),
        );
      }
      await recordAudit(em, actor, {
        entityType: 'MachineHire',
        entityId: h.id,
        action: 'UPDATE',
        newValue: { dayWorked: `${dateText}${input.hours ? ` (${input.hours} h)` : ''}` },
      });
    } else if (existing) {
      await repo.softDelete(existing.id);
      await recordAudit(em, actor, {
        entityType: 'MachineHire',
        entityId: h.id,
        action: 'UPDATE',
        oldValue: { dayWorked: dateText },
        newValue: { dayWorked: null },
      });
    }
  });
}

// ---------- Day sheets ----------

async function buildSheet(
  db: Db,
  actor: Pick<Actor, 'role'>,
  hireId: string,
  day: string,
): Promise<DaySheet | null> {
  const rows = await hireRows(
    db,
    `h.id = $1 AND h."rateType" = 'PER_DAY' AND h.status = 'RECORDED'`,
    [hireId],
    day,
  );
  const r = rows[0];
  if (!r) return null;
  const days = await tickedDays(db, hireId);
  const isAdmin = actor.role === 'ADMIN';
  return {
    hireId: r.id,
    hireNo: r.hireNo,
    siteId: r.siteId,
    machineDescription: r.machineDescription,
    supplierName: r.supplierName,
    fromDate: r.fromDate,
    returnedOn: r.returnedOn,
    today: day,
    windowFrom: isAdmin ? null : addDays(day, -(SUPERVISOR_DAY_WINDOW - 1)),
    lockedThrough: paidUpTo(
      days.map((d) => d.date),
      r.rate,
      r.paid,
    ),
    days: days.map((d) => ({ date: d.date, hours: d.hours, note: d.note })),
    money: isAdmin ? { rate: r.rate, charge: r.charge, paid: r.paid } : null,
  };
}

/** One hire's day sheet, if this person may work on its site. */
export async function getDaySheet(
  db: Db,
  actor: Actor,
  hireId: string,
  day: string = colomboToday(),
): Promise<DaySheet | null> {
  const [row] = (await db.query(
    `SELECT "siteId" FROM machine_hires WHERE id = $1 AND "deletedAt" IS NULL`,
    [hireId],
  )) as { siteId: string }[];
  if (!row) return null;
  await assertCanWorkOnSite(db, actor, row.siteId);
  return buildSheet(db, actor, hireId, day);
}

/**
 * Day sheets of the per-day hires on a site that are still there (or came back in the last
 * week), for My sites and the site page. A supervisor's sheets carry no money.
 */
export async function listDaySheets(
  db: Db,
  actor: Actor,
  siteId: string,
  day: string = colomboToday(),
): Promise<DaySheet[]> {
  await assertCanWorkOnSite(db, actor, siteId);
  const ids = (await db.query(
    `SELECT id FROM machine_hires
      WHERE "siteId" = $1 AND "rateType" = 'PER_DAY' AND status = 'RECORDED' AND "deletedAt" IS NULL
        AND ("returnedOn" IS NULL OR "returnedOn" >= $2::date)
      ORDER BY "fromDate", "hireNo"`,
    [siteId, addDays(day, -(SUPERVISOR_DAY_WINDOW - 1))],
  )) as { id: string }[];
  const sheets = await Promise.all(ids.map((r) => buildSheet(db, actor, r.id, day)));
  return sheets.filter((s): s is DaySheet => s !== null);
}
