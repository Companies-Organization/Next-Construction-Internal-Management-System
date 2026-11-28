import 'server-only';
import {
  buildPortalDashboard,
  type DashboardSiteInput,
  type PortalDashboard,
} from '@/lib/portal-dashboard';
import type { DataSource } from 'typeorm';
import type { PaymentRequestStatus } from '@/lib/payment-requests';
import type { PaymentMethod, PaymentStatus, SiteStatus, StageStatus } from '@/lib/sites';
import { cmpMoney, subMoney } from '@/lib/site-money';
import {
  colomboToday,
  dayPanel,
  groupByWeek,
  weekAnchor,
  type DayPanel,
  type PlanTaskCore,
  type PlanWeek,
} from '@/lib/site-plan';
import { t } from '@/lib/strings/en';
import { listPlanTasks, type PlanTaskView } from './site-plan.service';
import { getSite, type SiteDetail } from './site.service';

/**
 * Everything the client portal reads. Every query is scoped by the signed-in client's id in SQL
 * (`clientId = $1`); an id from the URL alone never decides what is shown. A site that belongs to
 * someone else is simply "not found" (no hint that it exists).
 */

export interface PortalSiteCard {
  id: string;
  siteNo: string;
  name: string;
  status: SiteStatus;
  city: string;
  startDate: string | null;
  expectedEndDate: string | null;
  totalDue: string;
  received: string;
  outstanding: string;
  receivedPercent: number;
  photoFileId: string | null;
  pendingRequests: number;
}

export interface PortalReceipt {
  id: string;
  receiptNo: string;
  paymentDate: string;
  amount: string;
  method: PaymentMethod;
  forLabel: string | null;
  status: PaymentStatus;
  slipFileId: string | null;
}

export interface PortalRequest {
  id: string;
  amount: string;
  paymentDate: string;
  method: PaymentMethod;
  referenceNo: string | null;
  note: string | null;
  slipFileId: string;
  forLabel: string | null;
  status: PaymentRequestStatus;
  rejectReason: string | null;
  createdAt: string;
  receiptNo: string | null;
  /** The receipt this became was voided later. */
  paymentVoided: boolean;
}

export interface PayTarget {
  value: string;
  label: string;
  left: string;
}

/** A plan task as the client sees it: what and when, and whether it is done. Not who did it. */
export type PortalTask = PlanTaskCore;

export interface PortalPlan {
  weeks: PlanWeek<PortalTask>[];
  panel: DayPanel<PortalTask>;
}

/** One day of progress as the client sees it: the text, the count and the photos. Nothing else. */
export interface PortalProgress {
  id: string;
  workDate: string;
  description: string;
  labourerCount: number;
  photoFileIds: string[];
}

export interface PortalSite {
  id: string;
  siteNo: string;
  name: string;
  status: SiteStatus;
  addressLine: string;
  city: string;
  district: string;
  startDate: string | null;
  expectedEndDate: string | null;
  description: string | null;
  photoFileIds: string[];
  totals: {
    contractValue: string;
    variations: string;
    totalDue: string;
    received: string;
    outstanding: string;
    receivedPercent: number;
  };
  stages: {
    id: string;
    name: string;
    amount: string;
    paid: string;
    balance: string;
    status: StageStatus;
    dueDate: string | null;
    milestone: string | null;
  }[];
  variations: { id: string; date: string; description: string; amount: string; paid: string }[];
  receipts: PortalReceipt[];
  requests: PortalRequest[];
  /** What a new payment request may point at (stages and extra work with money left). */
  payTargets: PayTarget[];
  plan: PortalPlan;
  /** Newest day first. */
  progress: PortalProgress[];
}

export async function listPortalSites(ds: DataSource, clientId: string): Promise<PortalSiteCard[]> {
  const rows = (await ds.query(
    `SELECT s.id, s."siteNo", s.name, s.status, s.city, s."startDate"::text AS "startDate", s."expectedEndDate"::text AS "expectedEndDate",
            s."photoFileIds"[1]::text AS "photoFileId",
            (s."contractValue" + COALESCE(v.total, 0))::text AS "totalDue",
            COALESCE(p.paid, 0)::text AS received,
            (s."contractValue" + COALESCE(v.total, 0) - COALESCE(p.paid, 0))::text AS outstanding,
            CASE WHEN s."contractValue" + COALESCE(v.total, 0) = 0 THEN 0
                 ELSE LEAST(100, round(COALESCE(p.paid, 0) * 100
                      / (s."contractValue" + COALESCE(v.total, 0))))::int END AS "receivedPercent",
            (SELECT count(*) FROM client_payment_requests r
              WHERE r."siteId" = s.id AND r.status = 'SUBMITTED' AND r."deletedAt" IS NULL)::int
              AS "pendingRequests"
       FROM sites s
       LEFT JOIN LATERAL (SELECT sum(amount) AS total FROM site_variations
                           WHERE "siteId" = s.id AND "deletedAt" IS NULL) v ON true
       LEFT JOIN LATERAL (SELECT sum(amount) AS paid FROM client_payments
                           WHERE "siteId" = s.id AND status = 'RECORDED' AND "deletedAt" IS NULL) p ON true
      WHERE s."clientId" = $1 AND s."deletedAt" IS NULL
      ORDER BY s."siteNo" DESC`,
    [clientId],
  )) as (Omit<PortalSiteCard, 'totalDue' | 'received' | 'outstanding'> & {
    totalDue: string;
    received: string;
    outstanding: string;
  })[];
  return rows.map((r) => ({
    ...r,
    totalDue: toMoney(r.totalDue),
    received: toMoney(r.received),
    outstanding: toMoney(r.outstanding),
  }));
}

const toMoney = (v: string): string => {
  const [whole = '0', frac = ''] = v.split('.');
  return `${whole}.${(frac + '00').slice(0, 2)}`;
};

/** Stages and extra work that still have money left to pay: what a payment may point at. */
export function payTargets(site: Pick<SiteDetail, 'stages' | 'variations'>): PayTarget[] {
  return [
    ...site.stages
      .filter((s) => cmpMoney(s.balance, '0') > 0)
      .map((s) => ({ value: `stage:${s.id}`, label: s.name, left: s.balance })),
    ...site.variations
      .filter((v) => cmpMoney(subMoney(v.amount, v.paid), '0') > 0)
      .map((v) => ({
        value: `variation:${v.id}`,
        label: `${t.portal.extraWorkPrefix}${v.description}`,
        left: subMoney(v.amount, v.paid),
      })),
  ];
}

/** The site if (and only if) it belongs to this client; otherwise null. */
export async function getPortalSite(
  ds: DataSource,
  clientId: string,
  siteId: string,
  now: Date = new Date(),
): Promise<PortalSite | null> {
  const own = (await ds.query(
    `SELECT id FROM sites WHERE id = $1 AND "clientId" = $2 AND "deletedAt" IS NULL`,
    [siteId, clientId],
  )) as unknown[];
  if (!own.length) return null;
  const site = await getSite(ds, siteId);
  if (!site) return null;

  const [receipts, requests, tasks, progress] = await Promise.all([
    ds.query(
      `SELECT p.id, p."receiptNo", p."paymentDate"::text AS "paymentDate", p.amount::text AS amount, p.method, p.status,
              p."slipFileId",
              COALESCE(st.name, CASE WHEN v.id IS NOT NULL THEN $3 || v.description END) AS "forLabel"
         FROM client_payments p
         LEFT JOIN site_payment_stages st ON st.id = p."stageId"
         LEFT JOIN site_variations v ON v.id = p."variationId"
        WHERE p."siteId" = $1 AND p."clientId" = $2 AND p."deletedAt" IS NULL
        ORDER BY p."paymentDate" DESC, p."receiptNo" DESC`,
      [siteId, clientId, t.portal.extraWorkPrefix],
    ) as Promise<PortalReceipt[]>,
    ds.query(
      `SELECT r.id, r.amount::text AS amount, r."paymentDate"::text AS "paymentDate", r.method, r."referenceNo", r.note,
              r."slipFileId", r.status, r."rejectReason", r."createdAt",
              p."receiptNo", COALESCE(p.status = 'VOIDED', false) AS "paymentVoided",
              COALESCE(st.name, CASE WHEN v.id IS NOT NULL THEN $3 || v.description END) AS "forLabel"
         FROM client_payment_requests r
         LEFT JOIN client_payments p ON p.id = r."paymentId"
         LEFT JOIN site_payment_stages st ON st.id = r."stageId"
         LEFT JOIN site_variations v ON v.id = r."variationId"
        WHERE r."siteId" = $1 AND r."clientId" = $2 AND r."deletedAt" IS NULL
        ORDER BY r."createdAt" DESC`,
      [siteId, clientId, t.portal.extraWorkPrefix],
    ) as Promise<(Omit<PortalRequest, 'createdAt'> & { createdAt: Date })[]>,
    listPlanTasks(ds, siteId),
    // Named columns only: who saved a record is not for the client.
    ds.query(
      `SELECT id, "workDate"::text AS "workDate", description, "labourerCount", "photoFileIds"
         FROM site_daily_progress
        WHERE "siteId" = $1 AND "deletedAt" IS NULL ORDER BY "workDate" DESC`,
      [siteId],
    ) as Promise<PortalProgress[]>,
  ]);

  const { totals } = site;
  return {
    id: site.id,
    siteNo: site.siteNo,
    name: site.name,
    status: site.status,
    addressLine: site.addressLine,
    city: site.city,
    district: site.district,
    startDate: site.startDate,
    expectedEndDate: site.expectedEndDate,
    description: site.description,
    photoFileIds: site.photoFileIds,
    totals: {
      contractValue: totals.contractValue,
      variations: totals.variations,
      totalDue: totals.totalDue,
      received: totals.received,
      outstanding: totals.outstanding,
      receivedPercent: totals.receivedPercent,
    },
    stages: site.stages.map((s) => ({
      id: s.id,
      name: s.name,
      amount: s.amount,
      paid: s.paid,
      balance: s.balance,
      status: s.status,
      dueDate: s.dueDate,
      milestone: s.milestone,
    })),
    variations: site.variations.map((v) => ({
      id: v.id,
      date: v.date,
      description: v.description,
      amount: v.amount,
      paid: v.paid,
    })),
    receipts,
    requests: requests.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
    payTargets: payTargets(site),
    plan: portalPlan(tasks, site.startDate, colomboToday(now)),
    progress,
  };
}

const toPortalTask = (t: PlanTaskView): PortalTask => ({
  id: t.id,
  title: t.title,
  details: t.details,
  startDate: t.startDate,
  endDate: t.endDate,
  done: t.done,
  doneAt: t.doneAt,
});

/** Weeks from the site start (or the first task) and the yesterday / today / tomorrow panel. */
export function portalPlan(
  tasks: PlanTaskView[],
  siteStart: string | null,
  today: string,
): PortalPlan {
  const anchor = weekAnchor(siteStart, tasks);
  const weeks = anchor ? groupByWeek(tasks, anchor, today) : [];
  const panel = dayPanel(tasks, today);
  return {
    weeks: weeks.map((w) => ({ ...w, tasks: w.tasks.map(toPortalTask) })),
    panel: {
      dates: panel.dates,
      yesterday: panel.yesterday.map(toPortalTask),
      today: panel.today.map(toPortalTask),
      tomorrow: panel.tomorrow.map(toPortalTask),
    },
  };
}

/** The client's own name for the portal header. */
export async function getPortalClientName(ds: DataSource, clientId: string): Promise<string> {
  const rows = (await ds.query(
    `SELECT COALESCE("companyName", "firstName" || ' ' || "lastName") AS name
       FROM clients WHERE id = $1 AND "deletedAt" IS NULL`,
    [clientId],
  )) as { name: string }[];
  return rows[0]?.name ?? '';
}

/**
 * May this client read the file? Only files tied to them: photos of their sites, progress photos, slips of their
 * payments and requests, or a payment slip they uploaded themselves and have not sent yet.
 */
export async function clientCanReadFile(
  ds: DataSource,
  who: { clientId: string; userId: string },
  fileId: string,
): Promise<boolean> {
  const rows = (await ds.query(
    `SELECT 1 WHERE
        EXISTS (SELECT 1 FROM client_payment_requests r
                 WHERE r."slipFileId" = $2 AND r."clientId" = $1 AND r."deletedAt" IS NULL)
     OR EXISTS (SELECT 1 FROM client_payments p
                 WHERE p."slipFileId" = $2 AND p."clientId" = $1 AND p."deletedAt" IS NULL)
     OR EXISTS (SELECT 1 FROM sites s
                 WHERE s."clientId" = $1 AND s."deletedAt" IS NULL AND $2::uuid = ANY (s."photoFileIds"))
     OR EXISTS (SELECT 1 FROM site_daily_progress d
                 JOIN sites s ON s.id = d."siteId" AND s."deletedAt" IS NULL
                 WHERE s."clientId" = $1 AND d."deletedAt" IS NULL AND $2::uuid = ANY (d."photoFileIds"))
     OR EXISTS (SELECT 1 FROM stored_files f
                 WHERE f.id = $2 AND f.purpose = 'PAYMENT_SLIP' AND f."createdBy" = $3)`,
    [who.clientId, fileId, who.userId],
  )) as unknown[];
  return rows.length > 0;
}

/**
 * The portal home: figures over all of this client's projects. Each project is read through
 * `getPortalSite`, so the same client scope and the same "no worker details" shape apply.
 */
export async function getPortalDashboard(
  ds: DataSource,
  clientId: string,
  now: Date = new Date(),
): Promise<PortalDashboard> {
  const list = await listPortalSites(ds, clientId);
  const sites = await Promise.all(list.map((s) => getPortalSite(ds, clientId, s.id, now)));
  const inputs: DashboardSiteInput[] = [];
  list.forEach((row, i) => {
    const s = sites[i];
    if (!s) return;
    inputs.push({
      id: s.id,
      siteNo: s.siteNo,
      name: s.name,
      status: s.status,
      totals: s.totals,
      stages: s.stages,
      tasks: s.plan.weeks.flatMap((w) => w.tasks.map((x) => ({ id: x.id, done: x.done }))),
      tasksToday: s.plan.panel.today.length,
      pendingRequests: row.pendingRequests,
      progress: s.progress,
    });
  });
  return buildPortalDashboard(inputs, colomboToday(now));
}
