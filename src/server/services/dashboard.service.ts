import 'server-only';
import Decimal from 'decimal.js';
import type { DataSource } from 'typeorm';
import type { SiteCostSummary } from '@/lib/site-costs';
import { cmpMoney, money, sumMoney } from '@/lib/site-money';
import type { SiteStatus } from '@/lib/sites';
import { wagesOwed } from './payroll.service';
import { countPendingRequests } from './payment-request.service';
import { siteCosts } from './site-costs.service';
import { countMachinesWaitingReturn } from './machine.service';

const today = (): string => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });
const m2 = (v: string | number | null | undefined) => money(new Decimal(v ?? 0));
const OPEN: SiteStatus[] = ['NOT_STARTED', 'IN_PROGRESS', 'ON_HOLD'];
/** Wages waiting longer than this are flagged. */
export const WAGES_LATE_DAYS = 7;

export interface DashboardSite {
  id: string;
  siteNo: string;
  name: string;
  clientName: string;
  status: SiteStatus;
  assigned: number;
  presentToday: number;
  /** Attendance rows marked today (any status). */
  marked: number;
  receivedPercent: number;
  costs: SiteCostSummary;
}

export interface Dashboard {
  sites: { inProgress: number; notStarted: number; onHold: number };
  workers: { assigned: number; present: number; marked: number };
  clientOutstanding: string;
  overdueStages: { siteId: string; siteNo: string; stage: string; dueDate: string; left: string }[];
  owedToSuppliers: string;
  suppliersOwed: number;
  wagesOwed: string;
  employeesOwed: number;
  wagesLate: number;
  /** Client payment requests waiting for the admin. */
  requestsWaiting: number;
  /** Machines still on completed or cancelled sites. */
  machinesWaiting: number;
  budget: { near: number; over: number };
  running: DashboardSite[];
}

/** Company figures for the dashboard, in a few grouped queries. */
export async function getDashboard(ds: DataSource): Promise<Dashboard> {
  const day = today();
  // Independent queries run in parallel (no waterfall); only site costs need the site list.
  const sitesQ = ds.query(
    `SELECT s.id, s."siteNo", s.name, s.status,
            COALESCE(c."companyName", c."firstName" || ' ' || c."lastName") AS "clientName",
            (SELECT count(*) FROM site_assignments a JOIN employees e ON e.id = a."employeeId"
              WHERE a."siteId" = s.id AND a."deletedAt" IS NULL AND e.status = 'ACTIVE'
                AND a."startDate" <= $1 AND (a."endDate" IS NULL OR a."endDate" >= $1))::int AS assigned,
            (SELECT count(*) FROM attendance t
              WHERE t."siteId" = s.id AND t.date = $1 AND t."deletedAt" IS NULL
                AND t.status IN ('PRESENT', 'HALF_DAY'))::int AS "presentToday",
            (SELECT count(*) FROM attendance t
              WHERE t."siteId" = s.id AND t.date = $1 AND t."deletedAt" IS NULL)::int AS marked
       FROM sites s JOIN clients c ON c.id = s."clientId"
      WHERE s."deletedAt" IS NULL AND s.status <> 'CANCELLED'
      ORDER BY s."siteNo" DESC`,
    [day],
  ) as Promise<Omit<DashboardSite, 'receivedPercent' | 'costs'>[]>;

  const overdueQ = ds.query(
    `SELECT * FROM (
       SELECT st."siteId", s."siteNo", st.name AS stage, st."dueDate"::text AS "dueDate",
              (st.amount - COALESCE((SELECT SUM(p.amount) FROM client_payments p
                                     WHERE p."stageId" = st.id AND p.status = 'RECORDED' AND p."deletedAt" IS NULL), 0))::text AS "left"
         FROM site_payment_stages st JOIN sites s ON s.id = st."siteId"
        WHERE s."deletedAt" IS NULL AND s.status <> 'CANCELLED' AND st."dueDate" < $1) x
      WHERE "left"::numeric > 0
      ORDER BY "dueDate"`,
    [day],
  ) as Promise<Dashboard['overdueStages']>;

  const supplierQ = ds.query(
    `SELECT COALESCE(SUM(x.owed), 0)::text AS owed, count(*) FILTER (WHERE x.owed > 0)::int AS suppliers FROM (
       SELECT su.id,
              COALESCE((SELECT SUM(d.total) FROM deliveries d
                         WHERE d."supplierId" = su.id AND d.status = 'RECORDED' AND d."deletedAt" IS NULL), 0)
            - COALESCE((SELECT SUM(p.amount) FROM supplier_payments p
                         WHERE p."supplierId" = su.id AND p.status = 'RECORDED' AND p."deletedAt" IS NULL), 0) AS owed
         FROM suppliers su WHERE su."deletedAt" IS NULL) x`,
  ) as Promise<{ owed: string; suppliers: number }[]>;

  const sites = await sitesQ;
  const [costs, overdue, [supplier], owedWages] = await Promise.all([
    siteCosts(
      ds,
      sites.map((s) => s.id),
    ),
    overdueQ,
    supplierQ,
    wagesOwed(ds),
  ]);
  const open = sites.filter((s) => OPEN.includes(s.status));
  const now = Date.parse(`${day}T00:00:00Z`);
  const late = owedWages.filter(
    (w) => (now - Date.parse(`${w.oldestPeriodTo}T00:00:00Z`)) / 86_400_000 > WAGES_LATE_DAYS,
  ).length;

  const all = sites.map((s) => costs.get(s.id)!);
  return {
    sites: {
      inProgress: sites.filter((s) => s.status === 'IN_PROGRESS').length,
      notStarted: sites.filter((s) => s.status === 'NOT_STARTED').length,
      onHold: sites.filter((s) => s.status === 'ON_HOLD').length,
    },
    workers: {
      assigned: open.reduce((a, s) => a + s.assigned, 0),
      present: open.reduce((a, s) => a + s.presentToday, 0),
      marked: open.reduce((a, s) => a + s.marked, 0),
    },
    clientOutstanding: sumMoney(
      all.map((c) => (cmpMoney(c.outstanding, '0') > 0 ? c.outstanding : '0')),
    ),
    overdueStages: overdue.map((o) => ({ ...o, left: m2(o.left) })),
    owedToSuppliers: m2(supplier?.owed),
    suppliersOwed: supplier?.suppliers ?? 0,
    wagesOwed: sumMoney(owedWages.map((w) => w.owed)),
    employeesOwed: owedWages.length,
    wagesLate: late,
    requestsWaiting: await countPendingRequests(ds),
    machinesWaiting: await countMachinesWaitingReturn(ds),
    budget: {
      near: open.filter((s) => costs.get(s.id)?.budgetLevel === 'NEAR').length,
      over: open.filter((s) => costs.get(s.id)?.budgetLevel === 'OVER').length,
    },
    running: open.map((s) => {
      const c = costs.get(s.id)!;
      const due = new Decimal(c.totalDue);
      return {
        ...s,
        costs: c,
        receivedPercent: due.isZero()
          ? 0
          : Math.min(100, new Decimal(c.received).dividedBy(due).times(100).round().toNumber()),
      };
    }),
  };
}
