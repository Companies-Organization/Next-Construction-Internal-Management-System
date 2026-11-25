import Decimal from 'decimal.js';
import type { EmploymentType } from './employees';
import { money } from './site-money';

/**
 * Wage rules (agreed):
 * - Daily wage and contract staff: daily rate × paid days.
 * - Monthly staff: salary ÷ 30 × paid days (paid per day, like daily wage).
 * - OT: the employee's fixed OT rate per hour, or (daily rate ÷ 8) × 1.5.
 * - Advances are deducted in full from the next pay run, capped at that run's gross pay;
 *   anything left carries to the run after.
 * - No EPF/ETF for now.
 * All maths is decimal.js on strings, rounded to cents only at the end of each amount.
 */

export const PAY_RUN_STATUSES = ['ACTIVE', 'CANCELLED'] as const;
export type PayRunStatus = (typeof PAY_RUN_STATUSES)[number];

export const LINE_PAY_STATUSES = ['UNPAID', 'PARTLY_PAID', 'PAID'] as const;
export type LinePayStatus = (typeof LINE_PAY_STATUSES)[number];

export const MONTH_DAYS = 30;
export const OT_MULTIPLIER = '1.5';
export const HOURS_PER_DAY = 8;
/** Longest period one pay run may cover. */
export const MAX_PAY_RUN_DAYS = 62;

export const PAY_RUN_NO_PREFIX = 'PR';
export const WAGE_PAYMENT_NO_PREFIX = 'PAY';
export const ADVANCE_NO_PREFIX = 'ADV';

export const formatPayRunNo = (n: number) => `${PAY_RUN_NO_PREFIX}-${String(n).padStart(4, '0')}`;
export const formatWagePaymentNo = (n: number) =>
  `${WAGE_PAYMENT_NO_PREFIX}-${String(n).padStart(5, '0')}`;
export const formatAdvanceNo = (n: number) => `${ADVANCE_NO_PREFIX}-${String(n).padStart(5, '0')}`;

const D = (v: string | number | null | undefined) => new Decimal(v ?? 0);

/** The pay for one full day, unrounded (monthly salaries divide by 30). */
function dayRateExact(type: EmploymentType, payRate: string): Decimal {
  return type === 'MONTHLY' ? D(payRate).dividedBy(MONTH_DAYS) : D(payRate);
}

/** Daily rate for display, in LKR to the cent. */
export const dayRate = (type: EmploymentType, payRate: string): string =>
  money(dayRateExact(type, payRate));

/** OT rate per hour: the fixed rate if set, else (daily rate ÷ 8) × 1.5. */
export function otRate(type: EmploymentType, payRate: string, fixedOtRate: string | null): string {
  if (fixedOtRate && !D(fixedOtRate).isZero()) return money(D(fixedOtRate));
  return money(dayRateExact(type, payRate).dividedBy(HOURS_PER_DAY).times(OT_MULTIPLIER));
}

export interface WorkInput {
  type: EmploymentType;
  payRate: string;
  /** Already resolved with otRate(). */
  otRate: string;
  /** Sum of day fractions, e.g. "5.50". */
  paidDays: string;
  otMinutes: number;
}

export interface WorkPay {
  basicPay: string;
  otPay: string;
  amount: string;
}

/** Pay for one block of work (one site within a pay run). */
export function workPay(w: WorkInput): WorkPay {
  const basic = D(money(dayRateExact(w.type, w.payRate).times(D(w.paidDays))));
  const ot = D(money(D(w.otRate).times(w.otMinutes).dividedBy(60)));
  return { basicPay: money(basic), otPay: money(ot), amount: money(basic.plus(ot)) };
}

export interface LineTotals {
  basicPay: string;
  otPay: string;
  grossPay: string;
  advanceDeduction: string;
  netPay: string;
}

/** Adds up a person's site blocks and takes off advances (never more than the gross). */
export function lineTotals(parts: WorkPay[], advanceBalance: string): LineTotals {
  const basic = parts.reduce((a, p) => a.plus(D(p.basicPay)), new Decimal(0));
  const ot = parts.reduce((a, p) => a.plus(D(p.otPay)), new Decimal(0));
  const gross = basic.plus(ot);
  const balance = Decimal.max(0, D(advanceBalance));
  const deduction = Decimal.min(balance, gross);
  return {
    basicPay: money(basic),
    otPay: money(ot),
    grossPay: money(gross),
    advanceDeduction: money(deduction),
    netPay: money(gross.minus(deduction)),
  };
}

export function linePayStatus(netPay: string, paid: string): LinePayStatus {
  if (D(paid).gte(D(netPay))) return 'PAID';
  return D(paid).gt(0) ? 'PARTLY_PAID' : 'UNPAID';
}

/** Whole days in a period, both ends included. Dates are YYYY-MM-DD. */
export function periodDays(from: string, to: string): number {
  const a = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
  const b = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10));
  return Math.round((b - a) / 86_400_000) + 1;
}
