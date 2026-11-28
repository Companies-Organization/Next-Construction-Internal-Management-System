import Decimal from 'decimal.js';
import { cmpMoney, sumMoney } from './site-money';
import type { SiteStatus, StageStatus } from './sites';

/** What the portal dashboard needs from each of the client's own projects. */
export interface DashboardSiteInput {
  id: string;
  siteNo: string;
  name: string;
  status: SiteStatus;
  totals: { totalDue: string; received: string; outstanding: string; receivedPercent: number };
  stages: { name: string; balance: string; status: StageStatus; dueDate: string | null }[];
  tasks: { id: string; done: boolean }[];
  tasksToday: number;
  pendingRequests: number;
  /** Newest day first. */
  progress: { workDate: string; description: string; labourerCount: number }[];
}

export interface PortalDashboardRow {
  id: string;
  siteNo: string;
  name: string;
  status: SiteStatus;
  receivedPercent: number;
  /** Tasks done out of all tasks; null when no plan has been entered. */
  workPercent: number | null;
  outstanding: string;
  lastUpdate: string | null;
}

export interface PaymentDue {
  siteId: string;
  siteName: string;
  stage: string;
  dueDate: string;
  left: string;
  overdue: boolean;
}

export interface LatestUpdate {
  siteId: string;
  siteName: string;
  workDate: string;
  description: string;
  labourerCount: number;
}

export interface PortalDashboard {
  projects: { total: number; inProgress: number; notStarted: number; completed: number };
  totalDue: string;
  received: string;
  outstanding: string;
  receivedPercent: number;
  waitingRequests: number;
  work: { total: number; done: number; percent: number | null; today: number };
  /** Labourers in today's progress records; null when no project has today's record yet. */
  labourersToday: number | null;
  lastUpdate: string | null;
  rows: PortalDashboardRow[];
  paymentsDue: PaymentDue[];
  latest: LatestUpdate[];
}

export const DASHBOARD_LIST_SIZE = 5;

const percent = (part: number, whole: number): number | null =>
  whole === 0 ? null : Math.round((part * 100) / whole);

function paidPercent(received: string, totalDue: string): number {
  if (cmpMoney(totalDue, '0') <= 0) return 0;
  const pct = new Decimal(received).dividedBy(totalDue).times(100).toDecimalPlaces(0).toNumber();
  return Math.min(100, Math.max(0, pct));
}

/** Pure summary of the client's projects for the portal home. Money stays as decimal strings. */
export function buildPortalDashboard(sites: DashboardSiteInput[], today: string): PortalDashboard {
  const totalDue = sumMoney(sites.map((s) => s.totals.totalDue));
  const received = sumMoney(sites.map((s) => s.totals.received));
  const outstanding = sumMoney(sites.map((s) => s.totals.outstanding));
  // A task that spans weeks is still one task.
  const tasks = sites.flatMap((s) => [...new Map(s.tasks.map((x) => [x.id, x])).values()]);
  const done = tasks.filter((x) => x.done).length;
  const todays = sites.flatMap((s) => s.progress.filter((p) => p.workDate === today));
  const lastUpdates = sites.map((s) => s.progress[0]?.workDate).filter((d): d is string => !!d);

  return {
    projects: {
      total: sites.length,
      inProgress: sites.filter((s) => s.status === 'IN_PROGRESS').length,
      notStarted: sites.filter((s) => s.status === 'NOT_STARTED').length,
      completed: sites.filter((s) => s.status === 'COMPLETED').length,
    },
    totalDue,
    received,
    outstanding,
    receivedPercent: paidPercent(received, totalDue),
    waitingRequests: sites.reduce((n, s) => n + s.pendingRequests, 0),
    work: {
      total: tasks.length,
      done,
      percent: percent(done, tasks.length),
      today: sites.reduce((n, s) => n + s.tasksToday, 0),
    },
    labourersToday: todays.length ? todays.reduce((n, p) => n + p.labourerCount, 0) : null,
    lastUpdate: lastUpdates.sort().at(-1) ?? null,
    rows: sites.map((s) => {
      const own = [...new Map(s.tasks.map((x) => [x.id, x])).values()];
      return {
        id: s.id,
        siteNo: s.siteNo,
        name: s.name,
        status: s.status,
        receivedPercent: s.totals.receivedPercent,
        workPercent: percent(own.filter((x) => x.done).length, own.length),
        outstanding: s.totals.outstanding,
        lastUpdate: s.progress[0]?.workDate ?? null,
      };
    }),
    paymentsDue: sites
      .flatMap((s) =>
        s.stages
          .filter((st) => st.dueDate && cmpMoney(st.balance, '0') > 0)
          .map((st) => ({
            siteId: s.id,
            siteName: s.name,
            stage: st.name,
            dueDate: st.dueDate as string,
            left: st.balance,
            overdue: st.status === 'OVERDUE',
          })),
      )
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, DASHBOARD_LIST_SIZE),
    latest: sites
      .flatMap((s) =>
        s.progress.map((p) => ({
          siteId: s.id,
          siteName: s.name,
          workDate: p.workDate,
          description: p.description,
          labourerCount: p.labourerCount,
        })),
      )
      .sort((a, b) => b.workDate.localeCompare(a.workDate))
      .slice(0, DASHBOARD_LIST_SIZE),
  };
}
