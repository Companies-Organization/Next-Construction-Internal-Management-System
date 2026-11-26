import 'server-only';
import Decimal from 'decimal.js';
import type { DataSource, EntityManager } from 'typeorm';
import type { EmploymentType } from '@/lib/employees';
import { formatDate } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import {
  dayRate,
  formatAdvanceNo,
  formatPayRunNo,
  formatWagePaymentNo,
  linePayStatus,
  lineTotals,
  otRate,
  workPay,
  type LinePayStatus,
  type PayRunStatus,
} from '@/lib/payroll';
import { cmpMoney, money, subMoney, sumMoney } from '@/lib/site-money';
import type { PaymentMethod, PaymentStatus } from '@/lib/sites';
import { t } from '@/lib/strings/en';
import type { ParsedListQuery } from '@/lib/validation/list-query';
import type {
  AdvanceData,
  CreatePayRunData,
  PayAllData,
  WagePaymentData,
} from '@/lib/validation/payroll';
import { AppError } from '@/server/auth/errors';
import {
  EmployeeAdvance,
  PayRun,
  PayRunLine,
  PayRunLineSite,
  WagePayment,
} from '@/server/entities';
import { recordAudit } from './audit.service';
import { dateRangeFilter, filterValues, likePattern } from './list-helpers';
import type { Actor } from './types';

const P = t.payroll;
const FIX = 'Please fix the highlighted fields.';
const period = (from: string, to: string) => `${formatDate(from)} – ${formatDate(to)}`;

// ---------- Shapes ----------

export interface SitePart {
  siteId: string;
  siteNo: string;
  siteName: string;
  paidDays: string;
  workedMinutes: number;
  otMinutes: number;
  basicPay: string;
  otPay: string;
  amount: string;
}

export interface PreviewRow {
  employeeId: string;
  employeeNo: string;
  employeeName: string;
  photoFileId: string | null;
  typeName: string;
  employmentType: EmploymentType;
  payRate: string;
  dayRate: string;
  otRate: string;
  paidDays: string;
  workedMinutes: number;
  otMinutes: number;
  sites: SitePart[];
  basicPay: string;
  otPay: string;
  grossPay: string;
  advanceBalance: string;
  advanceDeduction: string;
  netPay: string;
  /** Pay run that already covers some of these dates for this person. */
  blockedBy: string | null;
}

export interface PayRunRow {
  id: string;
  payRunNo: string;
  periodFrom: string;
  periodTo: string;
  status: PayRunStatus;
  employees: number;
  grossPay: string;
  advanceDeduction: string;
  netPay: string;
  paid: string;
  balance: string;
  payStatus: LinePayStatus;
  createdAt: string;
}

export interface PayLineView {
  id: string;
  employeeId: string;
  employeeNo: string;
  employeeName: string;
  photoFileId: string | null;
  typeName: string;
  employmentType: EmploymentType;
  payRate: string;
  dayRate: string;
  otRate: string;
  paidDays: string;
  workedMinutes: number;
  otMinutes: number;
  basicPay: string;
  otPay: string;
  grossPay: string;
  advanceDeduction: string;
  netPay: string;
  paid: string;
  balance: string;
  payStatus: LinePayStatus;
  sites: SitePart[];
}

export interface WagePaymentRow {
  id: string;
  paymentNo: string;
  lineId: string;
  payRunId: string;
  payRunNo: string;
  employeeId: string;
  employeeNo: string;
  employeeName: string;
  paymentDate: string;
  amount: string;
  method: PaymentMethod;
  referenceNo: string | null;
  notes: string | null;
  status: PaymentStatus;
  voidReason: string | null;
  voidedByName: string | null;
  voidedAt: string | null;
}

export interface PayRunDetail {
  id: string;
  payRunNo: string;
  periodFrom: string;
  periodTo: string;
  status: PayRunStatus;
  notes: string | null;
  createdAt: string;
  cancelledAt: string | null;
  cancelledByName: string | null;
  cancelReason: string | null;
  totals: {
    basicPay: string;
    otPay: string;
    grossPay: string;
    advanceDeduction: string;
    netPay: string;
    paid: string;
    balance: string;
  };
  lines: PayLineView[];
  payments: WagePaymentRow[];
}

export interface AdvanceRow {
  id: string;
  advanceNo: string;
  employeeId: string;
  employeeNo: string;
  employeeName: string;
  date: string;
  amount: string;
  method: PaymentMethod;
  referenceNo: string | null;
  notes: string | null;
  status: PaymentStatus;
  voidReason: string | null;
  voidedByName: string | null;
}

export interface EmployeePay {
  owed: string;
  advanceBalance: string;
  paidTotal: string;
  lines: (Omit<PayLineView, 'sites' | 'employeeName' | 'photoFileId' | 'typeName'> & {
    payRunId: string;
    payRunNo: string;
    periodFrom: string;
    periodTo: string;
  })[];
  payments: WagePaymentRow[];
  advances: AdvanceRow[];
}

// ---------- Helpers ----------

type Db = DataSource | EntityManager;

const nextNo = async (em: EntityManager, seq: string): Promise<number> => {
  const [{ n }] = (await em.query(`SELECT nextval('${seq}')::int AS n`)) as [{ n: number }];
  return n;
};

/** Advance balance per employee: advances given up to `upTo` (all if null) minus what pay runs took back. */
async function advanceBalances(
  db: Db,
  employeeIds: string[],
  upTo: string | null,
): Promise<Map<string, string>> {
  if (!employeeIds.length) return new Map();
  const rows = (await db.query(
    `SELECT e.id,
            (COALESCE((SELECT SUM(a.amount) FROM employee_advances a
                        WHERE a."employeeId" = e.id AND a.status = 'RECORDED' AND a."deletedAt" IS NULL
                          AND ($2::date IS NULL OR a.date <= $2::date)), 0)
             - COALESCE((SELECT SUM(l."advanceDeduction") FROM pay_run_lines l
                        WHERE l."employeeId" = e.id AND NOT l.cancelled AND l."deletedAt" IS NULL), 0))::text AS balance
       FROM employees e WHERE e.id = ANY($1)`,
    [employeeIds, upTo],
  )) as { id: string; balance: string }[];
  return new Map(rows.map((r) => [r.id, money(new Decimal(r.balance))]));
}

/** Works out wages for a period from attendance. Pass employeeIds to limit it. */
async function computePreview(
  db: Db,
  from: string,
  to: string,
  employeeIds?: string[],
): Promise<PreviewRow[]> {
  const work = (await db.query(
    `SELECT a."employeeId", a."siteId", s."siteNo", s.name AS "siteName",
            SUM(a."dayFraction")::text AS "paidDays",
            COALESCE(SUM(a."workedMinutes"), 0)::int AS "workedMinutes",
            SUM(a."otMinutes")::int AS "otMinutes"
       FROM attendance a JOIN sites s ON s.id = a."siteId"
      WHERE a."deletedAt" IS NULL AND a.date BETWEEN $1 AND $2
        AND ($3::uuid[] IS NULL OR a."employeeId" = ANY($3))
      GROUP BY a."employeeId", a."siteId", s."siteNo", s.name
      ORDER BY s."siteNo"`,
    [from, to, employeeIds ?? null],
  )) as {
    employeeId: string;
    siteId: string;
    siteNo: string;
    siteName: string;
    paidDays: string;
    workedMinutes: number;
    otMinutes: number;
  }[];
  const ids = [...new Set(work.map((w) => w.employeeId))];
  if (!ids.length) return [];

  const emps = (await db.query(
    `SELECT e.id, e."employeeNo", e."firstName", e."lastName", e."photoFileId", e."employmentType",
            e."payRate"::text AS "payRate", e."otHourlyRate"::text AS "otHourlyRate", t.name AS "typeName"
       FROM employees e JOIN employee_types t ON t.id = e."primaryTypeId"
      WHERE e.id = ANY($1) AND e."deletedAt" IS NULL`,
    [ids],
  )) as {
    id: string;
    employeeNo: string;
    firstName: string;
    lastName: string;
    photoFileId: string | null;
    employmentType: EmploymentType;
    payRate: string;
    otHourlyRate: string | null;
    typeName: string;
  }[];

  const blocked = (await db.query(
    `SELECT DISTINCT ON (l."employeeId") l."employeeId", r."payRunNo"
       FROM pay_run_lines l JOIN pay_runs r ON r.id = l."payRunId"
      WHERE l."employeeId" = ANY($1) AND NOT l.cancelled AND l."deletedAt" IS NULL
        AND daterange(l."periodFrom", l."periodTo", '[]') && daterange($2::date, $3::date, '[]')`,
    [ids, from, to],
  )) as { employeeId: string; payRunNo: string }[];
  const blockedBy = new Map(blocked.map((b) => [b.employeeId, b.payRunNo]));
  const balances = await advanceBalances(db, ids, to);

  const rows: PreviewRow[] = [];
  for (const e of emps) {
    const rate = otRate(e.employmentType, e.payRate, e.otHourlyRate);
    const sites: SitePart[] = work
      .filter((w) => w.employeeId === e.id)
      .map((w) => {
        const pay = workPay({
          type: e.employmentType,
          payRate: e.payRate,
          otRate: rate,
          paidDays: w.paidDays,
          otMinutes: w.otMinutes,
        });
        return {
          siteId: w.siteId,
          siteNo: w.siteNo,
          siteName: w.siteName,
          paidDays: money(new Decimal(w.paidDays)),
          workedMinutes: w.workedMinutes,
          otMinutes: w.otMinutes,
          ...pay,
        };
      });
    const balance = balances.get(e.id) ?? '0.00';
    const totals = lineTotals(sites, balance);
    if (cmpMoney(totals.grossPay, '0') <= 0) continue; // only absences / leave: nothing to pay
    rows.push({
      employeeId: e.id,
      employeeNo: e.employeeNo,
      employeeName: `${e.firstName} ${e.lastName}`,
      photoFileId: e.photoFileId,
      typeName: e.typeName,
      employmentType: e.employmentType,
      payRate: e.payRate,
      dayRate: dayRate(e.employmentType, e.payRate),
      otRate: rate,
      paidDays: sumMoney(sites.map((s) => s.paidDays)),
      workedMinutes: sites.reduce((a, s) => a + s.workedMinutes, 0),
      otMinutes: sites.reduce((a, s) => a + s.otMinutes, 0),
      sites,
      ...totals,
      advanceBalance: balance,
      blockedBy: blockedBy.get(e.id) ?? null,
    });
  }
  return rows.sort((a, b) => a.employeeName.localeCompare(b.employeeName));
}

/** The day after the latest active pay run ended (where the next one usually starts). */
export async function suggestedPayRunStart(ds: DataSource): Promise<string | null> {
  const [last] = (await ds.query(
    `SELECT ("periodTo" + 1)::text AS next FROM pay_runs
      WHERE status = 'ACTIVE' AND "deletedAt" IS NULL ORDER BY "periodTo" DESC LIMIT 1`,
  )) as { next: string }[];
  return last?.next ?? null;
}

export function previewPayRun(ds: DataSource, from: string, to: string): Promise<PreviewRow[]> {
  return computePreview(ds, from, to);
}

// ---------- Pay runs ----------

export async function createPayRun(
  ds: DataSource,
  input: CreatePayRunData,
  actor: Actor,
): Promise<{ id: string; payRunNo: string }> {
  try {
    return await ds.transaction(async (em) => {
      // Same lock as attendance saves and advances: nothing about these people changes meanwhile.
      await em.query(`SELECT id FROM employees WHERE id = ANY($1) ORDER BY id FOR UPDATE`, [
        input.employeeIds,
      ]);
      const rows = await computePreview(em, input.periodFrom, input.periodTo, input.employeeIds);
      const byId = new Map(rows.map((r) => [r.employeeId, r]));
      const problems: string[] = [];
      for (const id of input.employeeIds) {
        const r = byId.get(id);
        if (!r) problems.push(P.errors.nothingToPay);
        else if (r.blockedBy) problems.push(P.errors.alreadyIn(r.employeeName, r.blockedBy));
      }
      if (problems.length) throw new AppError(FIX, { employeeIds: [...new Set(problems)] });

      const run = em.getRepository(PayRun).create({
        payRunNo: formatPayRunNo(await nextNo(em, 'pay_run_no_seq')),
        periodFrom: input.periodFrom,
        periodTo: input.periodTo,
        status: 'ACTIVE',
        notes: input.notes,
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      await em.getRepository(PayRun).save(run);

      const chosen = input.employeeIds.map((id) => byId.get(id)!);
      for (const r of chosen) {
        const line = em.getRepository(PayRunLine).create({
          payRunId: run.id,
          employeeId: r.employeeId,
          periodFrom: run.periodFrom,
          periodTo: run.periodTo,
          cancelled: false,
          employmentType: r.employmentType,
          payRate: r.payRate,
          otRate: r.otRate,
          paidDays: r.paidDays,
          workedMinutes: r.workedMinutes,
          otMinutes: r.otMinutes,
          basicPay: r.basicPay,
          otPay: r.otPay,
          grossPay: r.grossPay,
          advanceDeduction: r.advanceDeduction,
          netPay: r.netPay,
          createdBy: actor.id,
          updatedBy: actor.id,
        });
        await em.getRepository(PayRunLine).save(line);
        await em.getRepository(PayRunLineSite).save(
          r.sites.map((s) =>
            em.getRepository(PayRunLineSite).create({
              lineId: line.id,
              siteId: s.siteId,
              paidDays: s.paidDays,
              workedMinutes: s.workedMinutes,
              otMinutes: s.otMinutes,
              basicPay: s.basicPay,
              otPay: s.otPay,
              amount: s.amount,
              createdBy: actor.id,
              updatedBy: actor.id,
            }),
          ),
        );
        await recordAudit(em, actor, {
          entityType: 'Employee',
          entityId: r.employeeId,
          action: 'UPDATE',
          newValue: {
            payRun: `${run.payRunNo} (${period(run.periodFrom, run.periodTo)}): ${r.paidDays} days, net ${formatLkr(r.netPay)}${
              cmpMoney(r.advanceDeduction, '0') > 0
                ? ` after ${formatLkr(r.advanceDeduction)} advance`
                : ''
            }`,
          },
        });
      }
      await recordAudit(em, actor, {
        entityType: 'PayRun',
        entityId: run.id,
        action: 'CREATE',
        newValue: {
          payRunNo: run.payRunNo,
          period: period(run.periodFrom, run.periodTo),
          employees: chosen.length,
          gross: sumMoney(chosen.map((r) => r.grossPay)),
          net: sumMoney(chosen.map((r) => r.netPay)),
        },
      });
      return { id: run.id, payRunNo: run.payRunNo };
    });
  } catch (err) {
    // Two pay runs created at the same instant: the database refuses the overlap.
    if ((err as { code?: string }).code === '23P01') throw new AppError(P.errors.overlapRace);
    throw err;
  }
}

const PAY_RUN_SORT: Record<string, string> = {
  payRunNo: 'r."payRunNo"',
  periodFrom: 'r."periodFrom"',
  netPay: '"netPay"',
  createdAt: 'r."createdAt"',
};

export async function listPayRuns(
  ds: DataSource,
  q: ParsedListQuery,
): Promise<{ rows: PayRunRow[]; total: number }> {
  const where: string[] = ['r."deletedAt" IS NULL'];
  const params: unknown[] = [];
  if (q.globalFilter) {
    params.push(likePattern(q.globalFilter));
    where.push(`r."payRunNo" ILIKE $${params.length}`);
  }
  const statuses = filterValues(q, 'status');
  if (statuses.length) {
    params.push(statuses);
    where.push(`r.status::text = ANY($${params.length})`);
  }
  // A pay run matches when its period overlaps the chosen dates.
  const range = dateRangeFilter(q, 'date');
  if (range.from) {
    params.push(range.from);
    where.push(`r."periodTo" >= $${params.length}`);
  }
  if (range.to) {
    params.push(range.to);
    where.push(`r."periodFrom" <= $${params.length}`);
  }
  const whereSql = where.join(' AND ');
  const order =
    q.sorting
      .filter((s) => PAY_RUN_SORT[s.id])
      .map((s) => `${PAY_RUN_SORT[s.id]} ${s.desc ? 'DESC' : 'ASC'}`)
      .join(', ') || 'r."periodTo" DESC, r."payRunNo" DESC';
  const [{ total }] = (await ds.query(
    `SELECT COUNT(*)::int AS total FROM pay_runs r WHERE ${whereSql}`,
    params,
  )) as [{ total: number }];
  const rows = (await ds.query(
    `SELECT r.id, r."payRunNo", r."periodFrom"::text AS "periodFrom", r."periodTo"::text AS "periodTo", r.status, r."createdAt",
            COUNT(l.id)::int AS employees,
            COALESCE(SUM(l."grossPay"), 0)::text AS "grossPay",
            COALESCE(SUM(l."advanceDeduction"), 0)::text AS "advanceDeduction",
            COALESCE(SUM(l."netPay"), 0)::text AS "netPay",
            COALESCE((SELECT SUM(p.amount) FROM wage_payments p
                       WHERE p."payRunId" = r.id AND p.status = 'RECORDED' AND p."deletedAt" IS NULL), 0)::text AS paid
       FROM pay_runs r LEFT JOIN pay_run_lines l ON l."payRunId" = r.id AND l."deletedAt" IS NULL
      WHERE ${whereSql}
      GROUP BY r.id
      ORDER BY ${order}
      LIMIT ${q.pageSize} OFFSET ${q.pageIndex * q.pageSize}`,
    params,
  )) as (Omit<PayRunRow, 'balance' | 'payStatus' | 'createdAt'> & { createdAt: Date })[];
  return {
    total,
    rows: rows.map((r) => {
      const grossPay = money(new Decimal(r.grossPay));
      const netPay = money(new Decimal(r.netPay));
      const paid = money(new Decimal(r.paid));
      return {
        ...r,
        grossPay,
        advanceDeduction: money(new Decimal(r.advanceDeduction)),
        netPay,
        paid,
        balance: r.status === 'CANCELLED' ? '0.00' : subMoney(netPay, paid),
        payStatus: linePayStatus(netPay, paid),
        createdAt: r.createdAt.toISOString(),
      };
    }),
  };
}

async function paymentRows(db: Db, where: string, params: unknown[]): Promise<WagePaymentRow[]> {
  const rows = (await db.query(
    `SELECT p.id, p."paymentNo", p."lineId", p."payRunId", r."payRunNo", p."employeeId", e."employeeNo",
            e."firstName" || ' ' || e."lastName" AS "employeeName", p."paymentDate"::text AS "paymentDate",
            p.amount::text AS amount, p.method, p."referenceNo", p.notes, p.status, p."voidReason", p."voidedByName", p."voidedAt"
       FROM wage_payments p
       JOIN pay_runs r ON r.id = p."payRunId"
       JOIN employees e ON e.id = p."employeeId"
      WHERE p."deletedAt" IS NULL AND ${where}
      ORDER BY p."paymentDate" DESC, p."paymentNo" DESC`,
    params,
  )) as (Omit<WagePaymentRow, 'voidedAt'> & { voidedAt: Date | null })[];
  return rows.map((r) => ({ ...r, voidedAt: r.voidedAt?.toISOString() ?? null }));
}

export async function getPayRun(ds: DataSource, id: string): Promise<PayRunDetail | null> {
  const run = await ds.getRepository(PayRun).findOne({ where: { id } });
  if (!run) return null;
  const lines = (await ds.query(
    `SELECT l.id, l."employeeId", e."employeeNo", e."firstName" || ' ' || e."lastName" AS "employeeName",
            e."photoFileId", t.name AS "typeName", l."employmentType", l."payRate"::text AS "payRate",
            l."otRate"::text AS "otRate", l."paidDays"::text AS "paidDays", l."workedMinutes", l."otMinutes",
            l."basicPay"::text AS "basicPay", l."otPay"::text AS "otPay", l."grossPay"::text AS "grossPay",
            l."advanceDeduction"::text AS "advanceDeduction", l."netPay"::text AS "netPay",
            COALESCE((SELECT SUM(p.amount) FROM wage_payments p
                       WHERE p."lineId" = l.id AND p.status = 'RECORDED' AND p."deletedAt" IS NULL), 0)::text AS paid
       FROM pay_run_lines l
       JOIN employees e ON e.id = l."employeeId"
       JOIN employee_types t ON t.id = e."primaryTypeId"
      WHERE l."payRunId" = $1 AND l."deletedAt" IS NULL
      ORDER BY e."firstName", e."lastName"`,
    [id],
  )) as (Omit<PayLineView, 'dayRate' | 'balance' | 'payStatus' | 'sites'> & { paid: string })[];
  const parts = (await ds.query(
    `SELECT ls."lineId", ls."siteId", s."siteNo", s.name AS "siteName", ls."paidDays"::text AS "paidDays",
            ls."workedMinutes", ls."otMinutes", ls."basicPay"::text AS "basicPay", ls."otPay"::text AS "otPay",
            ls.amount::text AS amount
       FROM pay_run_line_sites ls JOIN sites s ON s.id = ls."siteId"
      WHERE ls."lineId" = ANY($1) AND ls."deletedAt" IS NULL
      ORDER BY s."siteNo"`,
    [lines.map((l) => l.id)],
  )) as (SitePart & { lineId: string })[];

  const views: PayLineView[] = lines.map((l) => {
    const paid = money(new Decimal(l.paid));
    return {
      ...l,
      paid,
      dayRate: dayRate(l.employmentType, l.payRate),
      balance: run.status === 'CANCELLED' ? '0.00' : subMoney(l.netPay, paid),
      payStatus: linePayStatus(l.netPay, paid),
      sites: parts.filter((p) => p.lineId === l.id).map(({ lineId: _l, ...p }) => p),
    };
  });
  const sum = (k: keyof PayLineView) => sumMoney(views.map((v) => v[k] as string));
  const netPay = sum('netPay');
  const paid = sum('paid');
  return {
    id: run.id,
    payRunNo: run.payRunNo,
    periodFrom: run.periodFrom,
    periodTo: run.periodTo,
    status: run.status,
    notes: run.notes,
    createdAt: run.createdAt.toISOString(),
    cancelledAt: run.cancelledAt?.toISOString() ?? null,
    cancelledByName: run.cancelledByName,
    cancelReason: run.cancelReason,
    totals: {
      basicPay: sum('basicPay'),
      otPay: sum('otPay'),
      grossPay: sum('grossPay'),
      advanceDeduction: sum('advanceDeduction'),
      netPay,
      paid,
      balance: run.status === 'CANCELLED' ? '0.00' : subMoney(netPay, paid),
    },
    lines: views,
    payments: await paymentRows(ds, `p."payRunId" = $1`, [id]),
  };
}

export async function cancelPayRun(
  ds: DataSource,
  id: string,
  reason: string,
  actor: Actor,
): Promise<void> {
  await ds.transaction(async (em) => {
    const [run] = (await em.query(
      `SELECT id, "payRunNo", status, "periodFrom"::text AS "periodFrom", "periodTo"::text AS "periodTo"
         FROM pay_runs WHERE id = $1 AND "deletedAt" IS NULL FOR UPDATE`,
      [id],
    )) as {
      id: string;
      payRunNo: string;
      status: PayRunStatus;
      periodFrom: string;
      periodTo: string;
    }[];
    if (!run) throw new AppError(P.errors.notFound);
    if (run.status === 'CANCELLED') throw new AppError(P.errors.alreadyCancelled);
    const [{ n }] = (await em.query(
      `SELECT COUNT(*)::int AS n FROM wage_payments WHERE "payRunId" = $1 AND status = 'RECORDED' AND "deletedAt" IS NULL`,
      [id],
    )) as [{ n: number }];
    if (n > 0) throw new AppError(P.errors.hasPayments(n));

    await em.getRepository(PayRun).update(id, {
      status: 'CANCELLED',
      cancelledAt: new Date(),
      cancelledByName: actor.fullName,
      cancelReason: reason,
      updatedBy: actor.id,
    });
    const lines = await em.getRepository(PayRunLine).find({ where: { payRunId: id } });
    await em
      .getRepository(PayRunLine)
      .update({ payRunId: id }, { cancelled: true, updatedBy: actor.id });
    await recordAudit(em, actor, {
      entityType: 'PayRun',
      entityId: id,
      action: 'CANCEL',
      oldValue: { status: 'ACTIVE' },
      newValue: { status: 'CANCELLED', reason },
    });
    for (const l of lines)
      await recordAudit(em, actor, {
        entityType: 'Employee',
        entityId: l.employeeId,
        action: 'UPDATE',
        newValue: { payRunCancelled: `${run.payRunNo}: ${reason}` },
      });
  });
}

// ---------- Wage payments ----------

async function lockLine(em: EntityManager, lineId: string) {
  const [line] = (await em.query(
    `SELECT l.id, l."payRunId", l."employeeId", l."netPay"::text AS "netPay", l.cancelled, r."payRunNo",
            e."employeeNo", e."firstName" || ' ' || e."lastName" AS "employeeName"
       FROM pay_run_lines l
       JOIN pay_runs r ON r.id = l."payRunId"
       JOIN employees e ON e.id = l."employeeId"
      WHERE l.id = $1 AND l."deletedAt" IS NULL
        FOR UPDATE OF l`,
    [lineId],
  )) as {
    id: string;
    payRunId: string;
    employeeId: string;
    netPay: string;
    cancelled: boolean;
    payRunNo: string;
    employeeNo: string;
    employeeName: string;
  }[];
  if (!line) throw new AppError(P.errors.lineNotFound);
  const [{ paid }] = (await em.query(
    `SELECT COALESCE(SUM(amount), 0)::text AS paid FROM wage_payments
      WHERE "lineId" = $1 AND status = 'RECORDED' AND "deletedAt" IS NULL`,
    [lineId],
  )) as [{ paid: string }];
  return { ...line, left: subMoney(line.netPay, paid) };
}

async function insertPayment(
  em: EntityManager,
  line: Awaited<ReturnType<typeof lockLine>>,
  p: {
    paymentDate: string;
    amount: string;
    method: PaymentMethod;
    referenceNo: string | null;
    notes: string | null;
  },
  actor: Actor,
): Promise<string> {
  const repo = em.getRepository(WagePayment);
  const row = repo.create({
    paymentNo: formatWagePaymentNo(await nextNo(em, 'wage_payment_no_seq')),
    lineId: line.id,
    payRunId: line.payRunId,
    employeeId: line.employeeId,
    ...p,
    status: 'RECORDED',
    createdBy: actor.id,
    updatedBy: actor.id,
  });
  await repo.save(row);
  await recordAudit(em, actor, {
    entityType: 'WagePayment',
    entityId: row.id,
    action: 'CREATE',
    newValue: {
      paymentNo: row.paymentNo,
      payRun: line.payRunNo,
      employee: `${line.employeeNo} ${line.employeeName}`,
      date: row.paymentDate,
      amount: row.amount,
      method: row.method,
    },
  });
  await recordAudit(em, actor, {
    entityType: 'Employee',
    entityId: line.employeeId,
    action: 'UPDATE',
    newValue: { wagesPaid: `${row.paymentNo} — ${formatLkr(row.amount)} (${line.payRunNo})` },
  });
  return row.paymentNo;
}

export async function recordWagePayment(
  ds: DataSource,
  input: WagePaymentData,
  actor: Actor,
): Promise<{ paymentNo: string }> {
  return ds.transaction(async (em) => {
    const line = await lockLine(em, input.lineId);
    if (line.cancelled) throw new AppError(P.errors.runCancelled);
    if (cmpMoney(input.amount, line.left) > 0)
      throw new AppError(FIX, {
        amount: [
          cmpMoney(line.left, '0') <= 0
            ? P.errors.fullyPaid
            : P.errors.moreThanOwed(formatLkr(line.left)),
        ],
      });
    const { lineId: _l, ...p } = input;
    return { paymentNo: await insertPayment(em, line, p, actor) };
  });
}

/** Pays every remaining balance in a pay run in one go (pay day). */
export async function payAllRemaining(
  ds: DataSource,
  input: PayAllData,
  actor: Actor,
): Promise<{ count: number; total: string }> {
  return ds.transaction(async (em) => {
    const [run] = (await em.query(
      `SELECT status FROM pay_runs WHERE id = $1 AND "deletedAt" IS NULL FOR UPDATE`,
      [input.payRunId],
    )) as { status: PayRunStatus }[];
    if (!run) throw new AppError(P.errors.notFound);
    if (run.status === 'CANCELLED') throw new AppError(P.errors.runCancelled);
    const ids = (await em.query(
      `SELECT l.id FROM pay_run_lines l JOIN employees e ON e.id = l."employeeId"
        WHERE l."payRunId" = $1 AND l."deletedAt" IS NULL ORDER BY e."firstName", e."lastName"`,
      [input.payRunId],
    )) as { id: string }[];
    const amounts: string[] = [];
    for (const { id } of ids) {
      const line = await lockLine(em, id);
      if (cmpMoney(line.left, '0') <= 0) continue;
      await insertPayment(
        em,
        line,
        {
          paymentDate: input.paymentDate,
          amount: line.left,
          method: input.method,
          referenceNo: input.referenceNo,
          notes: null,
        },
        actor,
      );
      amounts.push(line.left);
    }
    if (!amounts.length) throw new AppError(P.errors.nothingLeft);
    return { count: amounts.length, total: sumMoney(amounts) };
  });
}

export async function voidWagePayment(
  ds: DataSource,
  id: string,
  reason: string,
  actor: Actor,
): Promise<void> {
  await ds.transaction(async (em) => {
    const p = await em.getRepository(WagePayment).findOne({ where: { id } });
    if (!p) throw new AppError(P.errors.paymentNotFound);
    await lockLine(em, p.lineId);
    const fresh = await em.getRepository(WagePayment).findOneOrFail({ where: { id } });
    if (fresh.status === 'VOIDED') throw new AppError(P.errors.alreadyVoided);
    await em.getRepository(WagePayment).update(id, {
      status: 'VOIDED',
      voidedAt: new Date(),
      voidedByName: actor.fullName,
      voidReason: reason,
      updatedBy: actor.id,
    });
    await recordAudit(em, actor, {
      entityType: 'WagePayment',
      entityId: id,
      action: 'VOID',
      oldValue: { status: 'RECORDED' },
      newValue: { status: 'VOIDED', reason },
    });
    await recordAudit(em, actor, {
      entityType: 'Employee',
      entityId: p.employeeId,
      action: 'UPDATE',
      newValue: { wagePaymentVoided: `${p.paymentNo} — ${formatLkr(p.amount)}: ${reason}` },
    });
  });
}

// ---------- Advances ----------

async function advanceRows(
  db: Db,
  where: string,
  params: unknown[],
  tail = '',
): Promise<AdvanceRow[]> {
  return (await db.query(
    `SELECT a.id, a."advanceNo", a."employeeId", e."employeeNo", e."firstName" || ' ' || e."lastName" AS "employeeName",
            a.date::text AS date, a.amount::text AS amount, a.method, a."referenceNo", a.notes, a.status,
            a."voidReason", a."voidedByName"
       FROM employee_advances a JOIN employees e ON e.id = a."employeeId"
      WHERE a."deletedAt" IS NULL AND ${where}
      ORDER BY a.date DESC, a."advanceNo" DESC ${tail}`,
    params,
  )) as AdvanceRow[];
}

export async function listAdvances(
  ds: DataSource,
  q: ParsedListQuery,
): Promise<{ rows: AdvanceRow[]; total: number }> {
  const where: string[] = ['TRUE'];
  const params: unknown[] = [];
  if (q.globalFilter) {
    params.push(likePattern(q.globalFilter));
    const n = params.length;
    where.push(
      `(a."advanceNo" ILIKE $${n} OR e."employeeNo" ILIKE $${n} OR (e."firstName" || ' ' || e."lastName") ILIKE $${n})`,
    );
  }
  for (const [id, col] of [
    ['status', 'a.status::text'],
    ['method', 'a.method::text'],
  ] as const) {
    const v = filterValues(q, id);
    if (v.length) {
      params.push(v);
      where.push(`${col} = ANY($${params.length})`);
    }
  }
  const range = dateRangeFilter(q, 'date');
  if (range.from) {
    params.push(range.from);
    where.push(`a.date >= $${params.length}`);
  }
  if (range.to) {
    params.push(range.to);
    where.push(`a.date <= $${params.length}`);
  }
  const whereSql = where.join(' AND ');
  const [{ total }] = (await ds.query(
    `SELECT COUNT(*)::int AS total FROM employee_advances a JOIN employees e ON e.id = a."employeeId"
      WHERE a."deletedAt" IS NULL AND ${whereSql}`,
    params,
  )) as [{ total: number }];
  const rows = await advanceRows(
    ds,
    whereSql,
    params,
    `LIMIT ${q.pageSize} OFFSET ${q.pageIndex * q.pageSize}`,
  );
  return { rows, total };
}

export async function giveAdvance(
  ds: DataSource,
  input: AdvanceData,
  actor: Actor,
): Promise<{ advanceNo: string }> {
  return ds.transaction(async (em) => {
    const [emp] = (await em.query(
      `SELECT id, status, "employeeNo", "firstName" || ' ' || "lastName" AS name, "joinDate"::text AS "joinDate"
         FROM employees WHERE id = $1 AND "deletedAt" IS NULL FOR UPDATE`,
      [input.employeeId],
    )) as { id: string; status: string; employeeNo: string; name: string; joinDate: string }[];
    if (!emp) throw new AppError(FIX, { employeeId: [P.errors.employeeNotFound] });
    if (emp.status !== 'ACTIVE') throw new AppError(FIX, { employeeId: [P.errors.notActive] });
    if (input.date < emp.joinDate)
      throw new AppError(FIX, { date: [P.errors.beforeJoin(formatDate(emp.joinDate))] });
    const repo = em.getRepository(EmployeeAdvance);
    const a = repo.create({
      advanceNo: formatAdvanceNo(await nextNo(em, 'advance_no_seq')),
      employeeId: emp.id,
      date: input.date,
      amount: input.amount,
      method: input.method,
      referenceNo: input.referenceNo,
      notes: input.notes,
      status: 'RECORDED',
      createdBy: actor.id,
      updatedBy: actor.id,
    });
    await repo.save(a);
    await recordAudit(em, actor, {
      entityType: 'EmployeeAdvance',
      entityId: a.id,
      action: 'CREATE',
      newValue: {
        advanceNo: a.advanceNo,
        employee: `${emp.employeeNo} ${emp.name}`,
        date: a.date,
        amount: a.amount,
      },
    });
    await recordAudit(em, actor, {
      entityType: 'Employee',
      entityId: emp.id,
      action: 'UPDATE',
      newValue: { advanceGiven: `${a.advanceNo} — ${formatLkr(a.amount)}` },
    });
    return { advanceNo: a.advanceNo };
  });
}

export async function voidAdvance(
  ds: DataSource,
  id: string,
  reason: string,
  actor: Actor,
): Promise<void> {
  await ds.transaction(async (em) => {
    const a = await em.getRepository(EmployeeAdvance).findOne({ where: { id } });
    if (!a) throw new AppError(P.errors.advanceNotFound);
    await em.query(`SELECT 1 FROM employees WHERE id = $1 FOR UPDATE`, [a.employeeId]);
    const fresh = await em.getRepository(EmployeeAdvance).findOneOrFail({ where: { id } });
    if (fresh.status === 'VOIDED') throw new AppError(P.errors.alreadyVoided);
    const balance = (await advanceBalances(em, [a.employeeId], null)).get(a.employeeId) ?? '0.00';
    // If a pay run already took this money back, voiding would leave a negative balance.
    if (cmpMoney(subMoney(balance, a.amount), '0') < 0)
      throw new AppError(P.errors.advanceRecovered);
    await em.getRepository(EmployeeAdvance).update(id, {
      status: 'VOIDED',
      voidedAt: new Date(),
      voidedByName: actor.fullName,
      voidReason: reason,
      updatedBy: actor.id,
    });
    await recordAudit(em, actor, {
      entityType: 'EmployeeAdvance',
      entityId: id,
      action: 'VOID',
      oldValue: { status: 'RECORDED' },
      newValue: { status: 'VOIDED', reason },
    });
    await recordAudit(em, actor, {
      entityType: 'Employee',
      entityId: a.employeeId,
      action: 'UPDATE',
      newValue: { advanceVoided: `${a.advanceNo} — ${formatLkr(a.amount)}: ${reason}` },
    });
  });
}

/** Active employees for the "give advance" picker, with their current advance balance. */
export async function advanceEmployeeOptions(ds: DataSource) {
  const rows = (await ds.query(
    `SELECT e.id, e."employeeNo", e."firstName" || ' ' || e."lastName" AS name, t.name AS "typeName"
       FROM employees e JOIN employee_types t ON t.id = e."primaryTypeId"
      WHERE e."deletedAt" IS NULL AND e.status = 'ACTIVE'
      ORDER BY e."firstName", e."lastName"`,
  )) as { id: string; employeeNo: string; name: string; typeName: string }[];
  const balances = await advanceBalances(
    ds,
    rows.map((r) => r.id),
    null,
  );
  return rows.map((r) => ({
    value: r.id,
    label: `${r.name} · ${r.employeeNo} · ${r.typeName}`,
    balance: balances.get(r.id) ?? '0.00',
  }));
}

// ---------- Employee & site views ----------

export async function getEmployeePay(ds: DataSource, employeeId: string): Promise<EmployeePay> {
  const lines = (await ds.query(
    `SELECT l.id, l."payRunId", r."payRunNo", l."periodFrom"::text AS "periodFrom", l."periodTo"::text AS "periodTo",
            l."employeeId", e."employeeNo", l."employmentType", l."payRate"::text AS "payRate", l."otRate"::text AS "otRate",
            l."paidDays"::text AS "paidDays", l."workedMinutes", l."otMinutes", l."basicPay"::text AS "basicPay",
            l."otPay"::text AS "otPay", l."grossPay"::text AS "grossPay", l."advanceDeduction"::text AS "advanceDeduction",
            l."netPay"::text AS "netPay",
            COALESCE((SELECT SUM(p.amount) FROM wage_payments p
                       WHERE p."lineId" = l.id AND p.status = 'RECORDED' AND p."deletedAt" IS NULL), 0)::text AS paid
       FROM pay_run_lines l
       JOIN pay_runs r ON r.id = l."payRunId"
       JOIN employees e ON e.id = l."employeeId"
      WHERE l."employeeId" = $1 AND NOT l.cancelled AND l."deletedAt" IS NULL
      ORDER BY l."periodTo" DESC`,
    [employeeId],
  )) as (EmployeePay['lines'][number] & { paid: string })[];
  const views = lines.map((l) => {
    const paid = money(new Decimal(l.paid));
    return {
      ...l,
      paid,
      dayRate: dayRate(l.employmentType, l.payRate),
      balance: subMoney(l.netPay, paid),
      payStatus: linePayStatus(l.netPay, paid),
    };
  });
  const payments = await paymentRows(ds, `p."employeeId" = $1`, [employeeId]);
  return {
    owed: sumMoney(views.map((v) => v.balance)),
    advanceBalance: (await advanceBalances(ds, [employeeId], null)).get(employeeId) ?? '0.00',
    paidTotal: sumMoney(payments.filter((p) => p.status === 'RECORDED').map((p) => p.amount)),
    lines: views,
    payments,
    advances: await advanceRows(ds, `a."employeeId" = $1`, [employeeId]),
  };
}

export interface SiteLabour {
  cost: string;
  paidDays: string;
  /** One row per pay run that included work on this site. */
  runs: {
    payRunId: string;
    payRunNo: string;
    periodFrom: string;
    periodTo: string;
    workers: number;
    paidDays: string;
    amount: string;
  }[];
}

/** Labour cost of a site from its pay runs (gross pay earned there; advances are not a site cost). */
export async function siteLabourCost(ds: DataSource, siteId: string): Promise<SiteLabour> {
  const runs = (await ds.query(
    `SELECT r.id AS "payRunId", r."payRunNo", r."periodFrom"::text AS "periodFrom", r."periodTo"::text AS "periodTo",
            COUNT(DISTINCT l."employeeId")::int AS workers,
            SUM(ls."paidDays")::text AS "paidDays", SUM(ls.amount)::text AS amount
       FROM pay_run_line_sites ls
       JOIN pay_run_lines l ON l.id = ls."lineId"
       JOIN pay_runs r ON r.id = l."payRunId"
      WHERE ls."siteId" = $1 AND ls."deletedAt" IS NULL AND NOT l.cancelled AND l."deletedAt" IS NULL
      GROUP BY r.id
      ORDER BY r."periodTo" DESC`,
    [siteId],
  )) as SiteLabour['runs'];
  const fixed = runs.map((r) => ({
    ...r,
    paidDays: money(new Decimal(r.paidDays)),
    amount: money(new Decimal(r.amount)),
  }));
  return {
    cost: sumMoney(fixed.map((r) => r.amount)),
    paidDays: sumMoney(fixed.map((r) => r.paidDays)),
    runs: fixed,
  };
}

export interface OwedRow {
  employeeId: string;
  employeeNo: string;
  employeeName: string;
  photoFileId: string | null;
  typeName: string;
  owed: string;
  runs: string;
  /** End date of the oldest pay run that still has a balance. */
  oldestPeriodTo: string;
}

/** Everyone still owed wages from active pay runs, longest waiting first. */
export async function wagesOwed(ds: DataSource): Promise<OwedRow[]> {
  const rows = (await ds.query(
    `SELECT x."employeeId", e."employeeNo", e."firstName" || ' ' || e."lastName" AS "employeeName",
            e."photoFileId", ty.name AS "typeName", SUM(x.balance)::text AS owed,
            string_agg(x."payRunNo", ', ' ORDER BY x."periodTo") AS runs,
            MIN(x."periodTo")::text AS "oldestPeriodTo"
       FROM (SELECT l."employeeId", r."payRunNo", l."periodTo",
                    l."netPay" - COALESCE((SELECT SUM(p.amount) FROM wage_payments p
                      WHERE p."lineId" = l.id AND p.status = 'RECORDED' AND p."deletedAt" IS NULL), 0) AS balance
               FROM pay_run_lines l JOIN pay_runs r ON r.id = l."payRunId"
              WHERE NOT l.cancelled AND l."deletedAt" IS NULL) x
       JOIN employees e ON e.id = x."employeeId"
       JOIN employee_types ty ON ty.id = e."primaryTypeId"
      WHERE x.balance > 0
      GROUP BY x."employeeId", e."employeeNo", e."firstName", e."lastName", e."photoFileId", ty.name
      ORDER BY MIN(x."periodTo"), e."firstName"`,
  )) as OwedRow[];
  return rows.map((r) => ({ ...r, owed: money(new Decimal(r.owed)) }));
}
