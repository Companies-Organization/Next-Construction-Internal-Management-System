import Decimal from 'decimal.js';
import { money } from './site-money';

/**
 * Site cost rules (agreed):
 * - Labour = pay runs as created + attendance not yet in a pay run, estimated at today's rates.
 * - Materials = recorded delivery bills (items), transport shown on its own.
 * - Machine hire = what is owed for rented machines so far; a bought machine charged to a site
 *   counts at its full price (Machine purchase).
 * - Machine repairs count against the site the machine was on that day; repairs at the
 *   store are company overhead.
 * - Budget: amber from 90% used, red once costs pass the budget.
 */

export const BUDGET_WARN_PERCENT = 90;

export const BUDGET_LEVELS = ['OK', 'NEAR', 'OVER'] as const;
export type BudgetLevel = (typeof BUDGET_LEVELS)[number];

const D = (v: string | number | null | undefined) => new Decimal(v || 0);

export interface CostParts {
  labourInRuns: string;
  labourEstimated: string;
  materials: string;
  transport: string;
  repairs: string;
  /** Rented machines: what is owed so far. */
  machineHire: string;
  /** Bought machines charged to this site at their full price. */
  machinePurchase: string;
  /** Site expenses (fuel, food, permits...): recorded and paid out at once. */
  expenses: string;
}

export interface MoneyIn {
  totalDue: string;
  received: string;
}

export interface SiteCostSummary extends CostParts {
  labour: string;
  total: string;
  budget: string | null;
  /** Whole percent of the budget used; null when there is no budget. */
  budgetUsedPercent: number | null;
  budgetLevel: BudgetLevel | null;
  totalDue: string;
  received: string;
  outstanding: string;
  /** totalDue − costs */
  profit: string;
  /** Money actually paid out for this site (wages share, suppliers, hire, repairs, purchases, expenses). */
  paidOut: string;
  /** received − paidOut */
  cash: string;
}

export function budgetLevel(total: string, budget: string | null): BudgetLevel | null {
  if (!budget || D(budget).lte(0)) return null;
  if (D(total).gt(D(budget))) return 'OVER';
  if (D(total).times(100).gte(D(budget).times(BUDGET_WARN_PERCENT))) return 'NEAR';
  return 'OK';
}

export function summariseCosts(
  parts: CostParts,
  income: MoneyIn,
  budget: string | null,
  paidOut: string,
): SiteCostSummary {
  const labour = D(parts.labourInRuns).plus(D(parts.labourEstimated));
  const total = labour
    .plus(D(parts.materials))
    .plus(D(parts.transport))
    .plus(D(parts.repairs))
    .plus(D(parts.machineHire))
    .plus(D(parts.machinePurchase))
    .plus(D(parts.expenses));
  const hasBudget = !!budget && D(budget).gt(0);
  return {
    labourInRuns: money(D(parts.labourInRuns)),
    labourEstimated: money(D(parts.labourEstimated)),
    materials: money(D(parts.materials)),
    transport: money(D(parts.transport)),
    repairs: money(D(parts.repairs)),
    machineHire: money(D(parts.machineHire)),
    machinePurchase: money(D(parts.machinePurchase)),
    expenses: money(D(parts.expenses)),
    labour: money(labour),
    total: money(total),
    budget: hasBudget ? money(D(budget)) : null,
    budgetUsedPercent: hasBudget
      ? total.dividedBy(D(budget)).times(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber()
      : null,
    budgetLevel: budgetLevel(money(total), budget),
    totalDue: money(D(income.totalDue)),
    received: money(D(income.received)),
    outstanding: money(D(income.totalDue).minus(D(income.received))),
    profit: money(D(income.totalDue).minus(total)),
    paidOut: money(D(paidOut)),
    cash: money(D(income.received).minus(D(paidOut))),
  };
}

/**
 * A pay line covers several sites; what has been paid on it (plus the advance it took back,
 * which was cash given earlier) is shared out in proportion to what was earned on each site.
 */
export function wagePaidShare(
  paidOnLine: string,
  advanceTaken: string,
  siteAmount: string,
  lineGross: string,
): string {
  if (D(lineGross).lte(0)) return '0.00';
  return money(D(paidOnLine).plus(D(advanceTaken)).times(D(siteAmount)).dividedBy(D(lineGross)));
}
