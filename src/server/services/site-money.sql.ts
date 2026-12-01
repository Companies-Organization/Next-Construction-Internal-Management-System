import 'server-only';

/**
 * The WHERE conditions that decide which records count towards a site's money. `siteCosts` (the
 * site page, lists, dashboard) and the site audit both build their queries from these, so the two
 * can never disagree about what counts. Each takes the table alias used in the query.
 */

/** Client, wage, supplier and expense records: recorded, not voided, not deleted. */
export const recordedSql = (a: string) => `${a}.status = 'RECORDED' AND ${a}."deletedAt" IS NULL`;

/** A pay-run line on a site that still counts (the pay run is not cancelled). */
export const liveLineSql = (ls: string, l: string) =>
  `${ls}."deletedAt" IS NULL AND NOT ${l}.cancelled AND ${l}."deletedAt" IS NULL`;

/** A repair or service: counts for the site chosen on it. */
export const liveRepairSql = (a: string) => `${a}."deletedAt" IS NULL`;

/** A bought machine charged to a site: counts at its live purchase price. */
export const livePurchaseSql = (a: string) =>
  `${a}."deletedAt" IS NULL AND ${a}."purchasePrice" IS NOT NULL`;
