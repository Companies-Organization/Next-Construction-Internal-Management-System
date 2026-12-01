import Decimal from 'decimal.js';
import { formatDate } from './format';
import { wagePaidShare } from './site-costs';
import { money, sumMoney } from './site-money';

/**
 * The site audit: every money line of one site, the cash flow with a running balance, and the
 * totals. Pure maths on decimal strings; the service loads the lines (src/server/services/site-audit.service.ts).
 *
 * Cash in = recorded client payments. Cash out = wages (payment share and advance taken back),
 * supplier payments for deliveries and for machine hire, repairs, machine purchases, site expenses.
 */

export const AUDIT_IN_KIND = 'CLIENT_PAYMENT' as const;
export const AUDIT_OUT_KINDS = [
  'WAGES',
  'WAGES_ADVANCE',
  'SUPPLIER_DELIVERY',
  'SUPPLIER_HIRE',
  'REPAIR',
  'MACHINE_PURCHASE',
  'EXPENSE',
] as const;
export type AuditOutKind = (typeof AUDIT_OUT_KINDS)[number];
export type AuditKind = typeof AUDIT_IN_KIND | AuditOutKind;

export interface AuditLine {
  /** YYYY-MM-DD */
  date: string;
  kind: AuditKind;
  direction: 'in' | 'out';
  /** The document number: RCPT-, SPAY-, EXP-... */
  ref: string;
  details: string;
  /** Method and reference / cheque, as text. */
  methodRef: string;
  recordedBy: string;
  amount: string;
  /** Lines of one date, direction and group are shown as one row in the cash flow (e.g. a pay run's wages). */
  group?: string;
  /** The text of that one row; `{n}` is the number of lines. */
  groupTitle?: string;
  /** Printed after the details, e.g. when a date is a guess. */
  note?: string;
}

export interface AuditPeriod {
  from: string | null;
  to: string | null;
}

const D = (v: string | number | null | undefined) => new Decimal(v || 0);

// ---------- Wages: the site's share of each payment ----------

export interface WageShareLine {
  kind: 'ADVANCE' | 'PAYMENT';
  date: string;
  /** The wage payment's id (null for the advance). */
  paymentId: string | null;
  paymentNo: string | null;
  amount: string;
}

/**
 * A pay line covers several sites; what was paid on it, and the advance it took back, is shared
 * out by what was earned on each site (`wagePaidShare`). To show each payment on its own date the
 * shares are cut from the running total, so they add up to `wagePaidShare` to the cent:
 * share k = round(Ck × site ÷ gross) − round(Ck−1 × site ÷ gross).
 * The advance counts first (dated at the pay run's end), then payments by date.
 */
export function splitWageShares(
  line: { gross: string; siteAmount: string; advance: string; periodTo: string },
  payments: { id: string; paymentNo: string; date: string; amount: string }[],
): WageShareLine[] {
  if (D(line.gross).lte(0)) return [];
  const ordered = [...payments].sort(
    (a, b) => a.date.localeCompare(b.date) || a.paymentNo.localeCompare(b.paymentNo),
  );
  const items: { head: Omit<WageShareLine, 'amount'>; raw: string }[] = [];
  if (D(line.advance).gt(0))
    items.push({
      head: { kind: 'ADVANCE', date: line.periodTo, paymentId: null, paymentNo: null },
      raw: line.advance,
    });
  for (const p of ordered)
    items.push({
      head: { kind: 'PAYMENT', date: p.date, paymentId: p.id, paymentNo: p.paymentNo },
      raw: p.amount,
    });

  const out: WageShareLine[] = [];
  let cumulative = new Decimal(0);
  let before = '0.00';
  for (const it of items) {
    cumulative = cumulative.plus(D(it.raw));
    const upTo = wagePaidShare(cumulative.toFixed(2), '0', line.siteAmount, line.gross);
    const share = money(D(upTo).minus(D(before)));
    before = upTo;
    if (D(share).gt(0)) out.push({ ...it.head, amount: share });
  }
  return out;
}

// ---------- Cash flow ----------

export interface FlowRow extends AuditLine {
  /** The running balance after this row. */
  balance: string;
}

export interface CashFlow {
  opening: string;
  rows: FlowRow[];
  totalIn: string;
  totalOut: string;
  closing: string;
}

const inPeriod = (date: string, p: AuditPeriod) =>
  (!p.from || date >= p.from) && (!p.to || date <= p.to);

const signed = (l: AuditLine) => (l.direction === 'in' ? D(l.amount) : D(l.amount).negated());

/** Within one day: money in first, then out, then by reference. */
const flowOrder = (a: AuditLine, b: AuditLine) =>
  a.date.localeCompare(b.date) ||
  (a.direction === b.direction ? 0 : a.direction === 'in' ? -1 : 1) ||
  a.ref.localeCompare(b.ref);

/**
 * Lines before `from` make the opening balance; lines from `from` to `to` (both days included)
 * are listed with a running balance; lines after `to` are left out.
 */
export function cashFlow(lines: AuditLine[], period: AuditPeriod): CashFlow {
  const opening = period.from
    ? lines.filter((l) => l.date < period.from!).reduce((a, l) => a.plus(signed(l)), new Decimal(0))
    : new Decimal(0);
  const inside = lines.filter((l) => inPeriod(l.date, period)).sort(flowOrder);
  let running = opening;
  let totalIn = new Decimal(0);
  let totalOut = new Decimal(0);
  const rows = inside.map((l) => {
    running = running.plus(signed(l));
    if (l.direction === 'in') totalIn = totalIn.plus(D(l.amount));
    else totalOut = totalOut.plus(D(l.amount));
    return { ...l, balance: money(running) };
  });
  return {
    opening: money(opening),
    rows,
    totalIn: money(totalIn),
    totalOut: money(totalOut),
    closing: money(running),
  };
}

/** One row of the cash flow: lines of the same date, direction and group are added together. */
export interface FlowGroup extends FlowRow {
  count: number;
}

/** Keeps the running balance of the last line of each group. Totals do not change. */
export function collapseFlow(rows: FlowRow[]): FlowGroup[] {
  const out: FlowGroup[] = [];
  for (const r of rows) {
    const last = out[out.length - 1];
    if (
      r.group &&
      last &&
      last.group === r.group &&
      last.date === r.date &&
      last.direction === r.direction
    ) {
      last.amount = sumMoney([last.amount, r.amount]);
      last.balance = r.balance;
      last.count += 1;
      continue;
    }
    out.push({ ...r, count: 1 });
  }
  return out.map((g) =>
    g.count > 1 && g.groupTitle
      ? {
          ...g,
          ref: g.group!,
          details: g.groupTitle.replace('{n}', String(g.count)),
          methodRef: '',
        }
      : g,
  );
}

// ---------- Totals ----------

export interface KindTotals {
  in: string;
  out: string;
  byKind: Record<AuditKind, string>;
}

export function totalsByKind(lines: AuditLine[]): KindTotals {
  const byKind = Object.fromEntries(
    [AUDIT_IN_KIND, ...AUDIT_OUT_KINDS].map((k) => [k, '0.00']),
  ) as Record<AuditKind, string>;
  for (const k of Object.keys(byKind) as AuditKind[])
    byKind[k] = sumMoney(lines.filter((l) => l.kind === k).map((l) => l.amount));
  return {
    in: sumMoney(lines.filter((l) => l.direction === 'in').map((l) => l.amount)),
    out: sumMoney(lines.filter((l) => l.direction === 'out').map((l) => l.amount)),
    byKind,
  };
}

// ---------- Still owed ----------

export interface StillOwed {
  /** Recorded delivery bills not yet paid. */
  suppliers: string;
  /** Machine hire charged so far, not yet paid. */
  hires: string;
  /** Pay-run labour not yet paid (site amount − the site's share paid). */
  workers: string;
  /** Attendance not yet in a pay run (an estimate). */
  estimate: string;
}

/** What the site owes. Equals total cost − paid out (repairs, purchases and expenses count as paid). */
export const stillOwedTotal = (o: StillOwed): string =>
  sumMoney([o.suppliers, o.hires, o.workers, o.estimate]);

// ---------- Corrections ----------

/** The fields of a machine hire whose change alters what is owed. Ticking a day is not one. */
const HIRE_MONEY_FIELDS = ['rate', 'total', 'from', 'site'];

/**
 * Which changed fields of an audit row count as a correction of an existing money record: an
 * edited expense, a changed hire rate / total / start, a purchase price changed after the charge
 * was made. Creations, first charges, removals and day ticks count for nothing (empty list).
 */
export function correctionFields(
  entityType: 'SiteExpense' | 'MachineHire' | 'Site',
  oldValue: Record<string, unknown> | null,
  newValue: Record<string, unknown> | null,
): string[] {
  const keys = [...new Set([...Object.keys(oldValue ?? {}), ...Object.keys(newValue ?? {})])];
  if (entityType === 'SiteExpense') return keys;
  if (entityType === 'MachineHire') return keys.filter((k) => HIRE_MONEY_FIELDS.includes(k));
  const was = oldValue?.machinePurchase;
  const now = newValue?.machinePurchase;
  return was && now && was !== now ? ['machinePurchase'] : [];
}

// ---------- The safety check ----------

export type AuditFigure = 'in' | 'out' | 'closing' | 'owed';

/**
 * Compares the audit with the site's own figures (whole project). Returns the figures that
 * differ; an empty list means the audit may be printed. Money is compared as text, to the cent.
 */
export function auditMismatch(
  whole: { totalIn: string; totalOut: string; closing: string },
  site: { received: string; paidOut: string; cash: string; total: string },
  owedTotal: string,
): AuditFigure[] {
  const out: AuditFigure[] = [];
  if (whole.totalIn !== site.received) out.push('in');
  if (whole.totalOut !== site.paidOut) out.push('out');
  if (whole.closing !== site.cash) out.push('closing');
  if (owedTotal !== money(D(site.total).minus(D(site.paidOut)))) out.push('owed');
  return out;
}

// ---------- Names ----------

export const auditFileName = (siteNo: string, p: AuditPeriod, today: string): string =>
  p.from && p.to ? `${siteNo}-audit-${p.from}_${p.to}.pdf` : `${siteNo}-audit-all-${today}.pdf`;

export const periodLabel = (p: AuditPeriod, whole: string): string =>
  p.from && p.to ? `${formatDate(p.from)} – ${formatDate(p.to)}` : whole;
