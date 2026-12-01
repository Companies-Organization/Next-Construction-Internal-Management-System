import 'server-only';
import Decimal from 'decimal.js';
import type { DataSource, EntityManager } from 'typeorm';
import { clientDisplayName } from '@/lib/clients';
import { formatDate } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import {
  AUDIT_IN_KIND,
  auditMismatch,
  cashFlow,
  collapseFlow,
  correctionFields,
  splitWageShares,
  stillOwedTotal,
  totalsByKind,
  type AuditLine,
  type AuditPeriod,
  type CashFlow,
  type FlowGroup,
  type KindTotals,
  type StillOwed,
} from '@/lib/site-audit';
import type { SiteCostSummary } from '@/lib/site-costs';
import { wagePaidShare } from '@/lib/site-costs';
import { cmpMoney, money, subMoney, sumMoney } from '@/lib/site-money';
import { colomboToday } from '@/lib/site-plan';
import type { PaymentMethod } from '@/lib/sites';
import { t } from '@/lib/strings/en';
import { AppError } from '@/server/auth/errors';
import { hireChargeSql } from './machine-hire.sql';
import { siteHires } from './machine-hire.service';
import { liveLineSql, livePurchaseSql, liveRepairSql, recordedSql } from './site-money.sql';
import { estimatedLabourRows, siteCosts } from './site-costs.service';
import { siteExpenseTotals, type ExpenseTypeTotal } from './site-expense.service';

const A = t.siteAudit;
const m2 = (v: string | number | null | undefined) => money(new Decimal(v ?? 0));
type Db = DataSource | EntityManager;

// ---------- Output ----------

export interface VoidedEntry {
  date: string;
  what: string;
  ref: string;
  details: string;
  amount: string;
  /** Only for a wage payment: the part of it that belongs to this site. */
  amountNote: string | null;
  voidedBy: string;
  voidedAt: string;
  reason: string;
}

export interface CorrectionEntry {
  date: string;
  what: string;
  ref: string;
  change: string;
  by: string;
  at: string;
}

export interface OwedBill {
  no: string;
  name: string;
  billed: string;
  paid: string;
  owed: string;
}

export interface OwedWorker {
  payRunNo: string;
  employee: string;
  siteAmount: string;
  paidShare: string;
  owed: string;
}

export interface SiteAudit {
  site: { id: string; siteNo: string; name: string; clientName: string };
  period: AuditPeriod;
  /** The Colombo date and time the report was made. */
  asAt: string;
  printedAt: string;
  printedBy: string;
  /** The whole project as at today: the same figures as the site page. */
  contractValue: string;
  extraWork: string;
  costs: SiteCostSummary;
  expensesByType: ExpenseTypeTotal[];
  /** Every money line of the whole project (not limited to the period). */
  allLines: AuditLine[];
  flow: CashFlow;
  flowRows: FlowGroup[];
  totals: KindTotals;
  owed: {
    client: string;
    suppliers: OwedBill[];
    hires: OwedBill[];
    workers: OwedWorker[];
    estimate: string;
    parts: StillOwed;
    total: string;
  };
  voided: VoidedEntry[];
  corrections: CorrectionEntry[];
  check: { totalIn: string; totalOut: string; closing: string; owed: string };
}

// ---------- Helpers ----------

const who = (name: string | null) => name ?? A.system;

const methodText = (
  method: PaymentMethod,
  reference: string | null,
  cheque?: { no: string | null; bank: string | null; date: string | null },
): string => {
  const label = t.sites.payments.methods[method];
  if (method === 'CHEQUE' && cheque?.no)
    return [label, cheque.no, cheque.bank, cheque.date ? formatDate(cheque.date) : null]
      .filter(Boolean)
      .join(' · ');
  return [label, reference].filter(Boolean).join(' · ');
};

const colomboDate = (d: Date | string) =>
  new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });
const colomboTime = (d: Date | string) =>
  new Date(d).toLocaleString('en-GB', {
    timeZone: 'Asia/Colombo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

// ---------- Loaders (each one uses the filters the site page uses) ----------

async function clientPayments(em: Db, siteId: string): Promise<AuditLine[]> {
  const rows = (await em.query(
    `SELECT p."paymentDate"::text AS date, p."receiptNo", p.amount::text AS amount, p.method,
            p."referenceNo", p."chequeNo", p."chequeBank", p."chequeDate"::text AS "chequeDate",
            st.name AS stage, v.description AS variation, u."fullName" AS by
       FROM client_payments p
       LEFT JOIN site_payment_stages st ON st.id = p."stageId"
       LEFT JOIN site_variations v ON v.id = p."variationId"
       LEFT JOIN users u ON u.id = p."createdBy"
      WHERE p."siteId" = $1 AND ${recordedSql('p')}`,
    [siteId],
  )) as {
    date: string;
    receiptNo: string;
    amount: string;
    method: PaymentMethod;
    referenceNo: string | null;
    chequeNo: string | null;
    chequeBank: string | null;
    chequeDate: string | null;
    stage: string | null;
    variation: string | null;
    by: string | null;
  }[];
  return rows.map((r) => ({
    date: r.date,
    kind: AUDIT_IN_KIND,
    direction: 'in',
    ref: r.receiptNo,
    details: r.stage ?? (r.variation ? `${A.pdf.extraWorkPrefix}${r.variation}` : ''),
    methodRef: methodText(r.method, r.referenceNo, {
      no: r.chequeNo,
      bank: r.chequeBank,
      date: r.chequeDate,
    }),
    recordedBy: who(r.by),
    amount: m2(r.amount),
  }));
}

interface WageLine {
  lineId: string;
  payRunNo: string;
  periodTo: string;
  employee: string;
  siteAmount: string;
  gross: string;
  advance: string;
  runBy: string | null;
}

async function wageLines(em: Db, siteId: string): Promise<WageLine[]> {
  return (await em.query(
    `SELECT l.id AS "lineId", r."payRunNo", r."periodTo"::text AS "periodTo",
            e."employeeNo" || ' ' || e."firstName" || ' ' || e."lastName" AS employee,
            ls.amount::text AS "siteAmount", l."grossPay"::text AS gross,
            l."advanceDeduction"::text AS advance, u."fullName" AS "runBy"
       FROM pay_run_line_sites ls
       JOIN pay_run_lines l ON l.id = ls."lineId"
       JOIN pay_runs r ON r.id = l."payRunId"
       JOIN employees e ON e.id = l."employeeId"
       LEFT JOIN users u ON u.id = r."createdBy"
      WHERE ls."siteId" = $1 AND ${liveLineSql('ls', 'l')}
      ORDER BY r."payRunNo", e."employeeNo"`,
    [siteId],
  )) as WageLine[];
}

interface WagePay {
  id: string;
  lineId: string;
  paymentNo: string;
  date: string;
  amount: string;
  method: PaymentMethod;
  referenceNo: string | null;
  by: string | null;
}

async function wagePayments(em: Db, lineIds: string[]): Promise<WagePay[]> {
  if (!lineIds.length) return [];
  return (await em.query(
    `SELECT p.id, p."lineId", p."paymentNo", p."paymentDate"::text AS date, p.amount::text AS amount,
            p.method, p."referenceNo", u."fullName" AS by
       FROM wage_payments p LEFT JOIN users u ON u.id = p."createdBy"
      WHERE p."lineId" = ANY($1) AND ${recordedSql('p')}`,
    [lineIds],
  )) as WagePay[];
}

/** Wages the site paid: its share of every payment, and of the advance each pay line took back. */
function wageAuditLines(lines: WageLine[], pays: WagePay[]): AuditLine[] {
  const out: AuditLine[] = [];
  for (const l of lines) {
    const mine = pays.filter((p) => p.lineId === l.lineId);
    const shares = splitWageShares(
      { gross: l.gross, siteAmount: l.siteAmount, advance: l.advance, periodTo: l.periodTo },
      mine,
    );
    for (const s of shares) {
      const p = mine.find((x) => x.id === s.paymentId);
      const common = {
        direction: 'out' as const,
        group: `${l.payRunNo}`,
        groupTitle: A.pdf.flowRowWages(l.payRunNo),
        amount: s.amount,
        date: s.date,
      };
      out.push(
        s.kind === 'ADVANCE'
          ? {
              ...common,
              kind: 'WAGES_ADVANCE',
              ref: l.payRunNo,
              details: `${l.employee} — ${A.kinds.WAGES_ADVANCE}`,
              methodRef: '',
              recordedBy: who(l.runBy),
            }
          : {
              ...common,
              kind: 'WAGES',
              ref: s.paymentNo ?? '',
              details: `${l.employee} · ${l.payRunNo}`,
              methodRef: methodText(p!.method, p!.referenceNo),
              recordedBy: who(p!.by),
            },
      );
    }
  }
  return out;
}

async function supplierPaymentLines(em: Db, siteId: string): Promise<AuditLine[]> {
  const rows = (await em.query(
    `SELECT p."paymentNo", p."paymentDate"::text AS date, p.method, p."referenceNo",
            a.amount::text AS amount, su.name AS supplier, d."deliveryNo", h."hireNo", u."fullName" AS by
       FROM supplier_payment_allocations a
       JOIN supplier_payments p ON p.id = a."paymentId"
       JOIN suppliers su ON su.id = p."supplierId"
       LEFT JOIN deliveries d ON d.id = a."deliveryId"
       LEFT JOIN machine_hires h ON h.id = a."hireId"
       LEFT JOIN users u ON u.id = p."createdBy"
      WHERE ${recordedSql('p')}
        AND ((d.id IS NOT NULL AND d."siteId" = $1 AND ${recordedSql('d')})
          OR (h.id IS NOT NULL AND h."siteId" = $1 AND ${recordedSql('h')}))`,
    [siteId],
  )) as {
    paymentNo: string;
    date: string;
    method: PaymentMethod;
    referenceNo: string | null;
    amount: string;
    supplier: string;
    deliveryNo: string | null;
    hireNo: string | null;
    by: string | null;
  }[];
  return rows.map((r) => ({
    date: r.date,
    kind: r.deliveryNo ? 'SUPPLIER_DELIVERY' : 'SUPPLIER_HIRE',
    direction: 'out',
    ref: r.paymentNo,
    details: `${r.supplier} → ${r.deliveryNo ?? r.hireNo}`,
    methodRef: methodText(r.method, r.referenceNo),
    recordedBy: who(r.by),
    amount: m2(r.amount),
    group: r.paymentNo,
    groupTitle: A.pdf.flowRowPayment(r.paymentNo),
  }));
}

async function repairLines(em: Db, siteId: string): Promise<AuditLine[]> {
  const rows = (await em.query(
    `SELECT mm.date::text AS date, mm.cost::text AS cost, mm.type, mm.description, mm.vendor,
            m."machineNo", m.name, u."fullName" AS by
       FROM machine_maintenance mm JOIN machines m ON m.id = mm."machineId"
       LEFT JOIN users u ON u.id = mm."createdBy"
      WHERE mm."siteId" = $1 AND ${liveRepairSql('mm')} AND mm.cost > 0`,
    [siteId],
  )) as {
    date: string;
    cost: string;
    description: string;
    vendor: string | null;
    machineNo: string;
    name: string;
    by: string | null;
  }[];
  return rows.map((r) => ({
    date: r.date,
    kind: 'REPAIR',
    direction: 'out',
    ref: r.machineNo,
    details: `${r.name} — ${r.description}`,
    methodRef: r.vendor ?? '',
    recordedBy: who(r.by),
    amount: m2(r.cost),
  }));
}

async function purchaseLines(em: Db, siteId: string): Promise<AuditLine[]> {
  const rows = (await em.query(
    `SELECT m."machineNo", m.name, m."purchaseDate"::text AS "purchaseDate", m."purchasePrice"::text AS price,
            m."createdAt" AS "machineCreated", uc."fullName" AS "machineBy",
            ch."createdAt" AS "chargedAt", ch."userName" AS "chargedBy"
       FROM machines m
       LEFT JOIN users uc ON uc.id = m."createdBy"
       LEFT JOIN LATERAL (
         SELECT a."createdAt", a."userName" FROM audit_logs a
          WHERE a."entityType" = 'Site' AND a."entityId" = m."chargeSiteId"::text
            AND a."newValue" ->> 'machinePurchase' LIKE m."machineNo" || ' %'
            AND a."oldValue" ->> 'machinePurchase' IS NULL
          ORDER BY a."createdAt" DESC LIMIT 1) ch ON TRUE
      WHERE m."chargeSiteId" = $1 AND ${livePurchaseSql('m')} AND m."purchasePrice" > 0`,
    [siteId],
  )) as {
    machineNo: string;
    name: string;
    purchaseDate: string | null;
    price: string;
    machineCreated: Date;
    machineBy: string | null;
    chargedAt: Date | null;
    chargedBy: string | null;
  }[];
  return rows.map((r) => ({
    date: r.purchaseDate ?? colomboDate(r.chargedAt ?? r.machineCreated),
    kind: 'MACHINE_PURCHASE',
    direction: 'out',
    ref: r.machineNo,
    details: r.name,
    methodRef: '',
    recordedBy: who(r.chargedBy ?? r.machineBy),
    amount: m2(r.price),
    note: r.purchaseDate ? undefined : A.pdf.noPurchaseDate,
  }));
}

async function expenseLines(em: Db, siteId: string): Promise<AuditLine[]> {
  const rows = (await em.query(
    `SELECT e.date::text AS date, e."expenseNo", e.amount::text AS amount, e.method, e."referenceNo",
            e.notes, ty.name AS type, u."fullName" AS by
       FROM site_expenses e JOIN expense_types ty ON ty.id = e."typeId"
       LEFT JOIN users u ON u.id = e."createdBy"
      WHERE e."siteId" = $1 AND ${recordedSql('e')}`,
    [siteId],
  )) as {
    date: string;
    expenseNo: string;
    amount: string;
    method: PaymentMethod;
    referenceNo: string | null;
    notes: string | null;
    type: string;
    by: string | null;
  }[];
  return rows.map((r) => ({
    date: r.date,
    kind: 'EXPENSE',
    direction: 'out',
    ref: r.expenseNo,
    details: r.notes ? `${r.type} — ${r.notes}` : r.type,
    methodRef: methodText(r.method, r.referenceNo),
    recordedBy: who(r.by),
    amount: m2(r.amount),
  }));
}

// ---------- Still owed ----------

async function owedSuppliers(em: Db, siteId: string): Promise<OwedBill[]> {
  const rows = (await em.query(
    `SELECT d."deliveryNo" AS no, su.name, d.total::text AS billed,
            COALESCE((SELECT SUM(a.amount) FROM supplier_payment_allocations a
                       JOIN supplier_payments p ON p.id = a."paymentId"
                      WHERE a."deliveryId" = d.id AND ${recordedSql('p')}), 0)::text AS paid
       FROM deliveries d JOIN suppliers su ON su.id = d."supplierId"
      WHERE d."siteId" = $1 AND ${recordedSql('d')} ORDER BY d."deliveryNo"`,
    [siteId],
  )) as { no: string; name: string; billed: string; paid: string }[];
  return rows
    .map((r) => ({
      no: r.no,
      name: r.name,
      billed: m2(r.billed),
      paid: m2(r.paid),
      owed: subMoney(r.billed, r.paid),
    }))
    .filter((r) => cmpMoney(r.owed, '0') !== 0);
}

async function owedHires(em: Db, siteId: string, day: string): Promise<OwedBill[]> {
  return (await siteHires(em, siteId, day))
    .filter((h) => h.status === 'RECORDED' && cmpMoney(h.owed, '0') !== 0)
    .map((h) => ({
      no: h.hireNo,
      name: `${h.supplierName} — ${h.machineDescription}`,
      billed: h.charge,
      paid: h.paid,
      owed: h.owed,
    }));
}

function owedWorkers(lines: WageLine[], pays: WagePay[]): OwedWorker[] {
  return lines
    .map((l) => {
      const paid = sumMoney(pays.filter((p) => p.lineId === l.lineId).map((p) => p.amount));
      const share = wagePaidShare(paid, l.advance, l.siteAmount, l.gross);
      return {
        payRunNo: l.payRunNo,
        employee: l.employee,
        siteAmount: m2(l.siteAmount),
        paidShare: share,
        owed: subMoney(l.siteAmount, share),
      };
    })
    .filter((w) => cmpMoney(w.owed, '0') !== 0);
}

// ---------- Voided and corrected ----------

async function voidedEntries(
  em: Db,
  siteId: string,
  wages: WageLine[],
  day: string,
): Promise<VoidedEntry[]> {
  const V = A.pdf.voided;
  const at = (d: Date | string | null) => (d ? colomboTime(d) : '');
  const out: VoidedEntry[] = [];

  const clients = (await em.query(
    `SELECT p."paymentDate"::text AS date, p."receiptNo" AS ref, p.amount::text AS amount,
            p."voidedByName" AS who, p."voidedAt" AS at, p."voidReason" AS reason
       FROM client_payments p WHERE p."siteId" = $1 AND p.status = 'VOIDED' AND p."deletedAt" IS NULL`,
    [siteId],
  )) as { date: string; ref: string; amount: string; who: string; at: Date; reason: string }[];
  for (const r of clients)
    out.push({
      date: r.date,
      what: V.clientPaymentVoided,
      ref: r.ref,
      details: '',
      amount: m2(r.amount),
      amountNote: null,
      voidedBy: r.who ?? '',
      voidedAt: at(r.at),
      reason: r.reason ?? '',
    });

  const wageIds = wages.map((w) => w.lineId);
  const wageVoids = wageIds.length
    ? ((await em.query(
        `SELECT p."lineId", p."paymentNo" AS ref, p."paymentDate"::text AS date, p.amount::text AS amount,
                p."voidedByName" AS who, p."voidedAt" AS at, p."voidReason" AS reason
           FROM wage_payments p
          WHERE p."lineId" = ANY($1) AND p.status = 'VOIDED' AND p."deletedAt" IS NULL`,
        [wageIds],
      )) as {
        lineId: string;
        ref: string;
        date: string;
        amount: string;
        who: string;
        at: Date;
        reason: string;
      }[])
    : [];
  for (const r of wageVoids) {
    const l = wages.find((w) => w.lineId === r.lineId)!;
    out.push({
      date: r.date,
      what: V.paymentVoided,
      ref: r.ref,
      details: `${l.employee} · ${l.payRunNo}`,
      amount: m2(r.amount),
      amountNote: `${V.wouldBe}: ${formatLkr(wagePaidShare(r.amount, '0', l.siteAmount, l.gross))}`,
      voidedBy: r.who ?? '',
      voidedAt: at(r.at),
      reason: r.reason ?? '',
    });
  }

  const supplierVoids = (await em.query(
    `SELECT p."paymentNo" AS ref, p."paymentDate"::text AS date, SUM(a.amount)::text AS amount,
            su.name AS supplier, p."voidedByName" AS who, p."voidedAt" AS at, p."voidReason" AS reason
       FROM supplier_payment_allocations a
       JOIN supplier_payments p ON p.id = a."paymentId"
       JOIN suppliers su ON su.id = p."supplierId"
       LEFT JOIN deliveries d ON d.id = a."deliveryId"
       LEFT JOIN machine_hires h ON h.id = a."hireId"
      WHERE p.status = 'VOIDED' AND p."deletedAt" IS NULL
        AND (d."siteId" = $1 OR h."siteId" = $1)
      GROUP BY p.id, su.name`,
    [siteId],
  )) as {
    ref: string;
    date: string;
    amount: string;
    supplier: string;
    who: string;
    at: Date;
    reason: string;
  }[];
  for (const r of supplierVoids)
    out.push({
      date: r.date,
      what: V.supplierPaymentVoided,
      ref: r.ref,
      details: r.supplier,
      amount: m2(r.amount),
      amountNote: null,
      voidedBy: r.who ?? '',
      voidedAt: at(r.at),
      reason: r.reason ?? '',
    });

  const bills = (await em.query(
    `SELECT 'D' AS k, d."deliveryDate"::text AS date, d."deliveryNo" AS ref, d.total::text AS amount,
            su.name AS details, d."voidedByName" AS who, d."voidedAt" AS at, d."voidReason" AS reason
       FROM deliveries d JOIN suppliers su ON su.id = d."supplierId"
      WHERE d."siteId" = $1 AND d.status = 'VOIDED' AND d."deletedAt" IS NULL
     UNION ALL
     SELECT 'H', h."fromDate"::text, h."hireNo", (${hireChargeSql('h', day)})::text,
            su.name || ' — ' || h."machineDescription", h."voidedByName", h."voidedAt", h."voidReason"
       FROM machine_hires h JOIN suppliers su ON su.id = h."supplierId"
      WHERE h."siteId" = $1 AND h.status = 'VOIDED' AND h."deletedAt" IS NULL
     UNION ALL
     SELECT 'E', e.date::text, e."expenseNo", e.amount::text, ty.name,
            e."voidedByName", e."voidedAt", e."voidReason"
       FROM site_expenses e JOIN expense_types ty ON ty.id = e."typeId"
      WHERE e."siteId" = $1 AND e.status = 'VOIDED' AND e."deletedAt" IS NULL`,
    [siteId],
  )) as {
    k: 'D' | 'H' | 'E';
    date: string;
    ref: string;
    amount: string;
    details: string;
    who: string;
    at: Date;
    reason: string;
  }[];
  for (const r of bills)
    out.push({
      date: r.date,
      what: r.k === 'D' ? V.deliveryVoided : r.k === 'H' ? V.hireVoided : V.expenseVoided,
      ref: r.ref,
      details: r.details,
      // A voided hire shows what it would have cost at this date.
      amount: m2(r.amount),
      amountNote: null,
      voidedBy: r.who ?? '',
      voidedAt: at(r.at),
      reason: r.reason ?? '',
    });

  const cancelled = (await em.query(
    `SELECT r."payRunNo" AS ref, r."periodTo"::text AS date, SUM(ls.amount)::text AS amount,
            r."cancelledByName" AS who, r."cancelledAt" AS at, r."cancelReason" AS reason
       FROM pay_run_line_sites ls
       JOIN pay_run_lines l ON l.id = ls."lineId"
       JOIN pay_runs r ON r.id = l."payRunId"
      WHERE ls."siteId" = $1 AND ls."deletedAt" IS NULL AND l."deletedAt" IS NULL
        AND r.status = 'CANCELLED'
      GROUP BY r.id`,
    [siteId],
  )) as { ref: string; date: string; amount: string; who: string; at: Date; reason: string }[];
  for (const r of cancelled)
    out.push({
      date: r.date,
      what: V.payRunCancelled,
      ref: r.ref,
      details: '',
      amount: m2(r.amount),
      amountNote: null,
      voidedBy: r.who ?? '',
      voidedAt: at(r.at),
      reason: r.reason ?? '',
    });

  return out.sort((a, b) => a.date.localeCompare(b.date) || a.ref.localeCompare(b.ref));
}

const changeText = (
  oldV: Record<string, unknown> | null,
  newV: Record<string, unknown> | null,
): string =>
  [...new Set([...Object.keys(oldV ?? {}), ...Object.keys(newV ?? {})])]
    .map((k) => {
      const f = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : String(v));
      return `${A.pdf.fields[k] ?? k}: ${A.pdf.voided.changedFromTo(f(oldV?.[k]), f(newV?.[k]))}`;
    })
    .join('; ');

async function correctionEntries(em: Db, siteId: string): Promise<CorrectionEntry[]> {
  const V = A.pdf.voided;
  const out: CorrectionEntry[] = [];
  const logs = (await em.query(
    `SELECT a."entityType", a."entityId", a."oldValue", a."newValue", a."userName",
            a."createdAt" AS at,
            e."expenseNo", e.date::text AS "expenseDate",
            h."hireNo", h."fromDate"::text AS "hireDate"
       FROM audit_logs a
       LEFT JOIN site_expenses e ON a."entityType" = 'SiteExpense' AND e.id::text = a."entityId"
       LEFT JOIN machine_hires h ON a."entityType" = 'MachineHire' AND h.id::text = a."entityId"
      WHERE a.action = 'UPDATE'
        AND ((a."entityType" = 'SiteExpense' AND e."siteId" = $1 AND e."deletedAt" IS NULL)
          OR (a."entityType" = 'MachineHire' AND h."siteId" = $1 AND h."deletedAt" IS NULL)
          OR (a."entityType" = 'Site' AND a."entityId" = $1::text
              AND (a."newValue" ? 'machinePurchase' OR a."oldValue" ? 'machinePurchase')))
      ORDER BY a."createdAt"`,
    [siteId],
  )) as {
    entityType: string;
    oldValue: Record<string, unknown> | null;
    newValue: Record<string, unknown> | null;
    userName: string | null;
    at: Date;
    expenseNo: string | null;
    expenseDate: string | null;
    hireNo: string | null;
    hireDate: string | null;
  }[];
  const text = (
    keys: string[],
    o: Record<string, unknown> | null,
    n: Record<string, unknown> | null,
  ) =>
    changeText(
      Object.fromEntries(keys.filter((k) => k in (o ?? {})).map((k) => [k, o![k]])),
      Object.fromEntries(keys.filter((k) => k in (n ?? {})).map((k) => [k, n![k]])),
    );
  for (const l of logs) {
    const base = { by: who(l.userName), at: colomboTime(l.at) };
    const type = l.entityType as 'SiteExpense' | 'MachineHire' | 'Site';
    const keys = correctionFields(type, l.oldValue, l.newValue);
    if (!keys.length) continue;
    if (type === 'SiteExpense')
      out.push({
        ...base,
        date: l.expenseDate!,
        what: V.expenseChanged,
        ref: l.expenseNo!,
        change: text(keys, l.oldValue, l.newValue),
      });
    else if (type === 'MachineHire')
      out.push({
        ...base,
        date: l.hireDate!,
        what: V.hireChanged,
        ref: l.hireNo!,
        change: text(keys, l.oldValue, l.newValue),
      });
    else {
      const was = l.oldValue!.machinePurchase as string;
      const now = l.newValue!.machinePurchase as string;
      out.push({
        ...base,
        date: colomboDate(l.at),
        what: V.purchaseChange,
        ref: now.split(' ')[0] ?? '',
        change: V.changedFromTo(was, now),
      });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.ref.localeCompare(b.ref));
}

// ---------- The audit ----------

/**
 * `siteCosts` runs its queries side by side; one transaction has one connection, which takes
 * one query at a time. This queues them instead of letting the driver complain.
 */
function oneAtATime(em: EntityManager): EntityManager {
  let last: Promise<unknown> = Promise.resolve();
  return {
    query: (sql: string, params?: unknown[]) => {
      const run = last.then(() => em.query(sql, params));
      last = run.catch(() => undefined);
      return run;
    },
  } as unknown as EntityManager;
}

const inRange = (date: string, p: AuditPeriod) =>
  (!p.from || date >= p.from) && (!p.to || date <= p.to);

export async function siteAudit(
  ds: DataSource,
  siteId: string,
  period: AuditPeriod,
  printedBy: string,
  now: Date = new Date(),
): Promise<SiteAudit> {
  const day = colomboToday(now);
  // One snapshot, so a payment saved while the report is made cannot make the figures disagree.
  return ds.transaction('REPEATABLE READ', async (tx) => {
    const em = oneAtATime(tx);
    const [site] = (await em.query(
      `SELECT s.id, s."siteNo", s.name, s."contractValue"::text AS "contractValue",
              COALESCE((SELECT SUM(v.amount) FROM site_variations v
                         WHERE v."siteId" = s.id AND v."deletedAt" IS NULL), 0)::text AS "extraWork",
              c."clientType", c."companyName", c."firstName", c."lastName"
         FROM sites s JOIN clients c ON c.id = s."clientId"
        WHERE s.id = $1 AND s."deletedAt" IS NULL`,
      [siteId],
    )) as {
      id: string;
      siteNo: string;
      name: string;
      contractValue: string;
      extraWork: string;
      clientType: 'INDIVIDUAL' | 'COMPANY';
      companyName: string | null;
      firstName: string;
      lastName: string;
    }[];
    if (!site) throw new AppError(A.errors.notFound);

    const costs = (await siteCosts(em, [siteId], day)).get(siteId)!;
    const wages = await wageLines(em, siteId);
    const pays = await wagePayments(
      em,
      wages.map((w) => w.lineId),
    );
    const allLines: AuditLine[] = [
      ...(await clientPayments(em, siteId)),
      ...wageAuditLines(wages, pays),
      ...(await supplierPaymentLines(em, siteId)),
      ...(await repairLines(em, siteId)),
      ...(await purchaseLines(em, siteId)),
      ...(await expenseLines(em, siteId)),
    ];

    const whole = cashFlow(allLines, { from: null, to: null });
    const owed = {
      client: costs.outstanding,
      suppliers: await owedSuppliers(em, siteId),
      hires: await owedHires(em, siteId, day),
      workers: owedWorkers(wages, pays),
      estimate: sumMoney((await estimatedLabourRows(em, [siteId])).map((r) => r.amount)),
    };
    const parts: StillOwed = {
      suppliers: sumMoney(owed.suppliers.map((x) => x.owed)),
      hires: sumMoney(owed.hires.map((x) => x.owed)),
      workers: sumMoney(owed.workers.map((x) => x.owed)),
      estimate: owed.estimate,
    };
    const owedTotal = stillOwedTotal(parts);
    const differ = auditMismatch(whole, costs, owedTotal);
    if (differ.length) {
      console.error('[site-audit] figures differ', {
        siteId,
        differ,
        whole: { in: whole.totalIn, out: whole.totalOut, closing: whole.closing },
        costs: { received: costs.received, paidOut: costs.paidOut, cash: costs.cash },
        owed: owedTotal,
      });
      throw new AppError(A.errors.mismatch);
    }

    const flow = cashFlow(allLines, period);
    const inside = allLines.filter((l) => inRange(l.date, period));
    return {
      site: {
        id: site.id,
        siteNo: site.siteNo,
        name: site.name,
        clientName: clientDisplayName(site),
      },
      period,
      asAt: day,
      printedAt: colomboTime(now),
      printedBy,
      contractValue: m2(site.contractValue),
      extraWork: m2(site.extraWork),
      costs,
      expensesByType: await siteExpenseTotals(em, siteId),
      allLines,
      flow,
      flowRows: collapseFlow(flow.rows),
      totals: totalsByKind(inside),
      owed: { ...owed, parts, total: owedTotal },
      voided: (await voidedEntries(em, siteId, wages, day)).filter((v) => inRange(v.date, period)),
      corrections: (await correctionEntries(em, siteId)).filter((c) => inRange(c.date, period)),
      check: {
        totalIn: whole.totalIn,
        totalOut: whole.totalOut,
        closing: whole.closing,
        owed: owedTotal,
      },
    };
  });
}
