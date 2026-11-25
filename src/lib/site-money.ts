import { formatLkr } from './money';
import Decimal from 'decimal.js';
import type { StageBasis, StageStatus } from './sites';

/**
 * Money maths for sites. Everything is done with decimal.js on strings — never JS floats.
 * Amounts are LKR with 2 decimals; percentages have up to 3 decimals.
 */

const D = (v: string | number | null | undefined) => new Decimal(v ?? 0);
export const money = (d: Decimal): string => d.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
export const sumMoney = (values: (string | null | undefined)[]): string =>
  money(values.reduce((a, v) => a.plus(D(v)), new Decimal(0)));
export const subMoney = (a: string, b: string): string => money(D(a).minus(D(b)));
export const cmpMoney = (a: string, b: string): number => D(a).comparedTo(D(b));

/** Rounding differences up to this are absorbed into the last percentage stage. */
const ROUNDING_TOLERANCE = new Decimal('1.00');

export interface StageInput {
  basis: StageBasis;
  /** For PERCENT stages, e.g. "30" or "33.333". */
  percent?: string | null;
  /** For FIXED stages, LKR. */
  amount?: string | null;
}

export type PlanCheck =
  | { ok: true; amounts: string[] }
  | { ok: false; message: string; totalPercent: string; totalAmount: string };

/**
 * Turns plan stages into LKR amounts and checks they add up to the contract value exactly.
 * Each percentage stage is rounded to cents; any rounding left over (≤ Rs 1) goes into the
 * last percentage stage so the total always matches the contract value to the cent.
 */
export function resolvePlan(contractValue: string, stages: StageInput[]): PlanCheck {
  const cv = D(contractValue);
  const amounts = stages.map((s) =>
    s.basis === 'PERCENT' ? cv.times(D(s.percent)).dividedBy(100) : D(s.amount),
  );
  const rounded = amounts.map((a) => new Decimal(money(a)));
  let total = rounded.reduce((a, b) => a.plus(b), new Decimal(0));
  const totalPercent = stages.reduce(
    (a, s) => (s.basis === 'PERCENT' ? a.plus(D(s.percent)) : a),
    new Decimal(0),
  );

  const lastPct = stages.map((s) => s.basis).lastIndexOf('PERCENT');
  const gap = cv.minus(total);
  if (!gap.isZero() && lastPct >= 0 && gap.abs().lte(ROUNDING_TOLERANCE)) {
    rounded[lastPct] = rounded[lastPct]!.plus(gap);
    total = cv;
  }

  const pctText = totalPercent.toFixed(3).replace(/\.?0+$/, '');
  const fail = (message: string): PlanCheck => ({
    ok: false,
    message,
    totalPercent: pctText,
    totalAmount: money(total),
  });
  if (stages.length === 0) return { ok: true, amounts: [] };
  if (stages.every((s) => s.basis === 'PERCENT') && !totalPercent.equals(100)) {
    return fail(`The stages add up to ${pctText}%. They must add up to 100%.`);
  }
  if (!total.equals(cv)) {
    return fail(
      `The stages add up to ${formatLkr(money(total))}, but the contract value is ${formatLkr(money(cv))}.`,
    );
  }
  if (rounded.some((a) => a.isNegative())) return fail('A stage cannot be negative.');
  return { ok: true, amounts: rounded.map((a) => money(a)) };
}

/** Status of one plan stage from what has been paid against it. `today` is YYYY-MM-DD. */
export function stageStatus(
  amount: string,
  paid: string,
  dueDate: string | null,
  today: string,
): StageStatus {
  if (D(paid).gte(D(amount))) return 'PAID';
  if (dueDate && dueDate < today) return 'OVERDUE';
  return D(paid).gt(0) ? 'PARTLY_PAID' : 'PENDING';
}

export interface SiteTotals {
  contractValue: string;
  variations: string;
  /** contract + variations */
  totalDue: string;
  received: string;
  /** totalDue − received */
  outstanding: string;
  budget: string | null;
  /** 0–100, how much of the total due has been received. */
  receivedPercent: number;
}

export function siteTotals(
  contractValue: string,
  variations: string,
  received: string,
  budget: string | null,
): SiteTotals {
  const totalDue = D(contractValue).plus(D(variations));
  const outstanding = totalDue.minus(D(received));
  const pct = totalDue.isZero()
    ? 0
    : D(received).dividedBy(totalDue).times(100).toDecimalPlaces(0).toNumber();
  return {
    contractValue: money(D(contractValue)),
    variations: money(D(variations)),
    totalDue: money(totalDue),
    received: money(D(received)),
    outstanding: money(outstanding),
    budget,
    receivedPercent: Math.min(100, Math.max(0, pct)),
  };
}
