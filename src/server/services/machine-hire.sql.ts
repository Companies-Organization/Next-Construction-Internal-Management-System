import 'server-only';

/**
 * SQL for machine hires. The charge rule is the same as `hireCharge` in `src/lib/machine-hire.ts`
 * (an integration test compares them). "Today" is the Colombo date from TypeScript, never the
 * database's CURRENT_DATE.
 */

/** A `YYYY-MM-DD` date as a SQL literal; throws for anything else, so it is safe to inline. */
export function dateLiteral(day: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error(`Not a date: ${day}`);
  return `'${day}'::date`;
}

/** Days ticked on hire `h` (an alias of machine_hires). */
export const hireDaysSql = (h = 'h') =>
  `(SELECT count(*) FROM machine_hire_days x WHERE x."hireId" = ${h}.id AND x."deletedAt" IS NULL)`;

/** What hire `h` costs so far at `day` (numeric). */
export function hireChargeSql(h: string, day: string): string {
  const today = dateLiteral(day);
  return `(CASE ${h}."rateType"
    WHEN 'PER_DAY' THEN ROUND(${h}.rate * ${hireDaysSql(h)}, 2)
    WHEN 'PER_MONTH' THEN COALESCE(${h}."totalOverride",
      ROUND(${h}.rate * GREATEST(0, LEAST(COALESCE(${h}."returnedOn", ${today}), ${today}) - ${h}."fromDate" + 1) / 30, 2))
    ELSE (CASE WHEN ${h}."fromDate" <= ${today} THEN ${h}.rate ELSE 0 END)
  END)`;
}

/** What has been paid against hire `h` (recorded payments only). */
export const hirePaidSql = (
  h = 'h',
) => `COALESCE((SELECT SUM(a.amount) FROM supplier_payment_allocations a
  JOIN supplier_payments p ON p.id = a."paymentId"
  WHERE a."hireId" = ${h}.id AND p.status = 'RECORDED' AND p."deletedAt" IS NULL), 0)`;

/** Recorded bills of supplier `s`: deliveries plus the hire charges so far. */
export const billedSql = (s: string, day: string) =>
  `(COALESCE((SELECT SUM(d.total) FROM deliveries d
              WHERE d."supplierId" = ${s}.id AND d.status = 'RECORDED' AND d."deletedAt" IS NULL), 0)
  + COALESCE((SELECT SUM(${hireChargeSql('h', day)}) FROM machine_hires h
              WHERE h."supplierId" = ${s}.id AND h.status = 'RECORDED' AND h."deletedAt" IS NULL), 0))`;
