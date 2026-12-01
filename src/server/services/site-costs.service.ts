import 'server-only';
import Decimal from 'decimal.js';
import type { DataSource, EntityManager } from 'typeorm';
import type { EmploymentType } from '@/lib/employees';
import { otRate, workPay } from '@/lib/payroll';
import { summariseCosts, wagePaidShare, type SiteCostSummary } from '@/lib/site-costs';
import { money, sumMoney } from '@/lib/site-money';
import { colomboToday } from '@/lib/site-plan';
import { hireChargeSql } from './machine-hire.sql';
import { liveLineSql, livePurchaseSql, liveRepairSql, recordedSql } from './site-money.sql';

type Db = DataSource | EntityManager;
const m2 = (v: string | number | null | undefined) => money(new Decimal(v ?? 0));

const bySite = (rows: { siteId: string; v: string }[]) => new Map(rows.map((r) => [r.siteId, r.v]));

/**
 * Costs, income, budget use, profit and cash position for many sites at once
 * (a handful of grouped queries, not one per site).
 */
export async function siteCosts(
  db: Db,
  siteIds: string[],
  day: string = colomboToday(),
): Promise<Map<string, SiteCostSummary>> {
  const out = new Map<string, SiteCostSummary>();
  if (!siteIds.length) return out;
  const ids = [siteIds];

  const sites = (await db.query(
    `SELECT id, "contractValue"::text AS "contractValue", budget::text AS budget FROM sites WHERE id = ANY($1)`,
    ids,
  )) as { id: string; contractValue: string; budget: string | null }[];

  const [
    variations,
    received,
    labourRuns,
    wagesPaid,
    materials,
    supplierPaid,
    repairs,
    hires,
    hirePaid,
    purchases,
    expenses,
  ] = await Promise.all([
    db.query(
      `SELECT "siteId", SUM(amount)::text AS v FROM site_variations
          WHERE "siteId" = ANY($1) AND "deletedAt" IS NULL GROUP BY "siteId"`,
      ids,
    ),
    db.query(
      `SELECT "siteId", SUM(amount)::text AS v FROM client_payments
          WHERE "siteId" = ANY($1) AND ${recordedSql('client_payments')} GROUP BY "siteId"`,
      ids,
    ),
    db.query(
      `SELECT ls."siteId", SUM(ls.amount)::text AS v
           FROM pay_run_line_sites ls JOIN pay_run_lines l ON l.id = ls."lineId"
          WHERE ls."siteId" = ANY($1) AND ${liveLineSql('ls', 'l')}
          GROUP BY ls."siteId"`,
      ids,
    ),
    db.query(
      `SELECT ls."siteId", ls.amount::text AS "siteAmount", l."grossPay"::text AS gross,
                l."advanceDeduction"::text AS advance,
                COALESCE((SELECT SUM(p.amount) FROM wage_payments p
                           WHERE p."lineId" = l.id AND ${recordedSql('p')}), 0)::text AS paid
           FROM pay_run_line_sites ls JOIN pay_run_lines l ON l.id = ls."lineId"
          WHERE ls."siteId" = ANY($1) AND ${liveLineSql('ls', 'l')}`,
      ids,
    ) as Promise<
      { siteId: string; siteAmount: string; gross: string; advance: string; paid: string }[]
    >,
    db.query(
      `SELECT "siteId", SUM("itemsTotal")::text AS items, SUM("transportCharge")::text AS transport
           FROM deliveries WHERE "siteId" = ANY($1) AND ${recordedSql('deliveries')}
          GROUP BY "siteId"`,
      ids,
    ) as Promise<{ siteId: string; items: string; transport: string }[]>,
    db.query(
      `SELECT d."siteId", SUM(a.amount)::text AS v
           FROM supplier_payment_allocations a
           JOIN supplier_payments p ON p.id = a."paymentId"
           JOIN deliveries d ON d.id = a."deliveryId"
          WHERE d."siteId" = ANY($1) AND ${recordedSql('p')} AND ${recordedSql('d')}
          GROUP BY d."siteId"`,
      ids,
    ),
    // Repairs and services count for the site chosen when they were recorded.
    db.query(
      `SELECT "siteId", SUM(cost)::text AS v FROM machine_maintenance
          WHERE "siteId" = ANY($1) AND ${liveRepairSql('machine_maintenance')} GROUP BY "siteId"`,
      ids,
    ),
    // Rented machines: what is owed so far (days ticked, days on site, or the fixed amount).
    db.query(
      `SELECT h."siteId", SUM(${hireChargeSql('h', day)})::text AS v FROM machine_hires h
          WHERE h."siteId" = ANY($1) AND ${recordedSql('h')}
          GROUP BY h."siteId"`,
      ids,
    ),
    db.query(
      `SELECT h."siteId", SUM(a.amount)::text AS v
           FROM supplier_payment_allocations a
           JOIN supplier_payments p ON p.id = a."paymentId"
           JOIN machine_hires h ON h.id = a."hireId"
          WHERE h."siteId" = ANY($1) AND ${recordedSql('p')} AND ${recordedSql('h')}
          GROUP BY h."siteId"`,
      ids,
    ),
    // A bought machine charged to a site counts at its full purchase price.
    db.query(
      `SELECT "chargeSiteId" AS "siteId", SUM("purchasePrice")::text AS v FROM machines
          WHERE "chargeSiteId" = ANY($1) AND ${livePurchaseSql('machines')} GROUP BY "chargeSiteId"`,
      ids,
    ),
    // Site expenses are paid out at once.
    db.query(
      `SELECT "siteId", SUM(amount)::text AS v FROM site_expenses
          WHERE "siteId" = ANY($1) AND ${recordedSql('site_expenses')} GROUP BY "siteId"`,
      ids,
    ),
  ]);

  const estimated = await estimatedLabour(db, siteIds);
  const varMap = bySite(variations as { siteId: string; v: string }[]);
  const recMap = bySite(received as { siteId: string; v: string }[]);
  const runMap = bySite(labourRuns as { siteId: string; v: string }[]);
  const supMap = bySite(supplierPaid as { siteId: string; v: string }[]);
  const repMap = bySite(repairs as { siteId: string; v: string }[]);
  const hireMap = bySite(hires as { siteId: string; v: string }[]);
  const hirePaidMap = bySite(hirePaid as { siteId: string; v: string }[]);
  const purchaseMap = bySite(purchases as { siteId: string; v: string }[]);
  const expenseMap = bySite(expenses as { siteId: string; v: string }[]);
  const matMap = new Map(materials.map((r) => [r.siteId, r]));

  for (const s of sites) {
    const wages = sumMoney(
      wagesPaid
        .filter((w) => w.siteId === s.id)
        .map((w) => wagePaidShare(w.paid, w.advance, w.siteAmount, w.gross)),
    );
    const repairsCost = m2(repMap.get(s.id));
    out.set(
      s.id,
      summariseCosts(
        {
          labourInRuns: m2(runMap.get(s.id)),
          labourEstimated: estimated.get(s.id) ?? '0.00',
          materials: m2(matMap.get(s.id)?.items),
          transport: m2(matMap.get(s.id)?.transport),
          repairs: repairsCost,
          machineHire: m2(hireMap.get(s.id)),
          machinePurchase: m2(purchaseMap.get(s.id)),
          expenses: m2(expenseMap.get(s.id)),
        },
        {
          totalDue: sumMoney([s.contractValue, varMap.get(s.id) ?? '0']),
          received: m2(recMap.get(s.id)),
        },
        s.budget,
        // Repairs, machine purchases and expenses have no separate payment record, so they count as paid.
        sumMoney([
          wages,
          m2(supMap.get(s.id)),
          m2(hirePaidMap.get(s.id)),
          repairsCost,
          m2(purchaseMap.get(s.id)),
          m2(expenseMap.get(s.id)),
        ]),
      ),
    );
  }
  return out;
}

export interface EstimatedLabourRow {
  siteId: string;
  employeeId: string;
  employeeNo: string;
  employeeName: string;
  paidDays: string;
  otMinutes: number;
  amount: string;
}

/**
 * Attendance not yet in an active pay run, priced with each employee's current rates
 * (the same maths as a pay run, so the estimate matches what the pay run will say).
 */
export async function estimatedLabourRows(
  db: Db,
  siteIds: string[],
): Promise<EstimatedLabourRow[]> {
  const rows = (await db.query(
    `SELECT a."siteId", a."employeeId", e."employeeNo", e."firstName" || ' ' || e."lastName" AS "employeeName",
            e."employmentType", e."payRate"::text AS "payRate", e."otHourlyRate"::text AS "otHourlyRate",
            SUM(a."dayFraction")::text AS "paidDays", SUM(a."otMinutes")::int AS "otMinutes"
       FROM attendance a JOIN employees e ON e.id = a."employeeId"
      WHERE a."siteId" = ANY($1) AND a."deletedAt" IS NULL
        AND NOT EXISTS (SELECT 1 FROM pay_run_lines l
                         WHERE l."employeeId" = a."employeeId" AND NOT l.cancelled AND l."deletedAt" IS NULL
                           AND a.date BETWEEN l."periodFrom" AND l."periodTo")
      GROUP BY a."siteId", a."employeeId", e."employeeNo", e."firstName", e."lastName",
               e."employmentType", e."payRate", e."otHourlyRate"
      ORDER BY e."firstName", e."lastName"`,
    [siteIds],
  )) as (Omit<EstimatedLabourRow, 'amount'> & {
    employmentType: EmploymentType;
    payRate: string;
    otHourlyRate: string | null;
  })[];
  return rows.map((r) => ({
    siteId: r.siteId,
    employeeId: r.employeeId,
    employeeNo: r.employeeNo,
    employeeName: r.employeeName,
    paidDays: m2(r.paidDays),
    otMinutes: r.otMinutes,
    amount: workPay({
      type: r.employmentType,
      payRate: r.payRate,
      otRate: otRate(r.employmentType, r.payRate, r.otHourlyRate),
      paidDays: r.paidDays,
      otMinutes: r.otMinutes,
    }).amount,
  }));
}

export async function estimatedLabour(db: Db, siteIds: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const r of await estimatedLabourRows(db, siteIds))
    out.set(r.siteId, sumMoney([out.get(r.siteId) ?? '0', r.amount]));
  return out;
}

/** Repairs charged to one site, for the site report. */
export async function siteRepairs(db: Db, siteId: string) {
  return (await db.query(
    `SELECT mm.id, mm.date::text AS date, mm.type, mm.description, mm.cost::text AS cost, mm.vendor,
            m."machineNo", m.name AS "machineName"
       FROM machine_maintenance mm JOIN machines m ON m.id = mm."machineId"
      WHERE mm."siteId" = $1 AND mm."deletedAt" IS NULL
      ORDER BY mm.date`,
    [siteId],
  )) as {
    id: string;
    date: string;
    type: string;
    description: string;
    cost: string;
    vendor: string | null;
    machineNo: string;
    machineName: string;
  }[];
}

/** Bought machines charged to one site, for the site report. */
export async function siteMachinePurchases(db: Db, siteId: string) {
  const rows = (await db.query(
    `SELECT "machineNo", name AS "machineName", "purchaseDate"::text AS "purchaseDate",
            "purchasePrice"::text AS price
       FROM machines WHERE "chargeSiteId" = $1 AND "deletedAt" IS NULL
      ORDER BY "purchaseDate", "machineNo"`,
    [siteId],
  )) as { machineNo: string; machineName: string; purchaseDate: string | null; price: string }[];
  return rows.map((r) => ({ ...r, price: m2(r.price) }));
}

/** Everything for the one-click site report (Excel). */
export async function getSiteReport(ds: DataSource, siteId: string) {
  const { siteLabourCost } = await import('./payroll.service');
  const { listDeliveries } = await import('./supplier.service');
  const { listPayments } = await import('./site.service');
  const { siteHires } = await import('./machine-hire.service');
  const { siteExpenses, siteExpenseTotals } = await import('./site-expense.service');
  const q = { pageIndex: 0, pageSize: 5000, sorting: [], globalFilter: '' };
  const [
    costs,
    labour,
    estimated,
    deliveries,
    payments,
    repairs,
    hires,
    purchases,
    expenses,
    expensesByType,
  ] = await Promise.all([
    siteCosts(ds, [siteId]),
    siteLabourCost(ds, siteId),
    estimatedLabourRows(ds, [siteId]),
    listDeliveries(ds, { ...q, columnFilters: [{ id: 'siteId', value: [siteId] }] }),
    listPayments(ds, { ...q, columnFilters: [] }, { siteId }),
    siteRepairs(ds, siteId),
    siteHires(ds, siteId),
    siteMachinePurchases(ds, siteId),
    siteExpenses(ds, siteId),
    siteExpenseTotals(ds, siteId),
  ]);
  return {
    costs: costs.get(siteId)!,
    labourRuns: labour.runs,
    estimated,
    deliveries: deliveries.rows,
    payments: payments.rows,
    repairs: repairs.map((r) => ({ ...r, cost: m2(r.cost) })),
    hires,
    purchases,
    expenses,
    expensesByType,
  };
}
export type SiteReport = Awaited<ReturnType<typeof getSiteReport>>;
