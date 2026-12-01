import Decimal from 'decimal.js';
import { addDays } from './site-plan';
import { money } from './site-money';

/**
 * Rented machines (machine hire). A hire is open from its start date until "Returned".
 * - PER_DAY: paid only for the days the machine worked (the day sheet): days ticked × daily rate.
 * - PER_MONTH: days on site ÷ 30 × monthly rate; an optional total replaces the worked-out figure.
 * - FIXED: the amount, owed in full from the start date.
 * Dates are `YYYY-MM-DD`; "today" is the Colombo date, passed in. No I/O.
 */

export const HIRE_RATE_TYPES = ['PER_DAY', 'PER_MONTH', 'FIXED'] as const;
export type HireRateType = (typeof HIRE_RATE_TYPES)[number];

export const HIRE_NO_PREFIX = 'HIRE';
export const formatHireNo = (n: number): string =>
  `${HIRE_NO_PREFIX}-${String(n).padStart(5, '0')}`;

/** A supervisor may tick today and the 6 days before. */
export const SUPERVISOR_DAY_WINDOW = 7;

const DAY_MS = 86_400_000;
const dayNumber = (date: string): number => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
};
const D = (v: string | number | null | undefined) => new Decimal(v || 0);

/** Days from `from` to `to`, counting both dates; 0 when `to` is before `from`. */
export const daysInclusive = (from: string, to: string): number =>
  to < from ? 0 : dayNumber(to) - dayNumber(from) + 1;

/** Days the machine has been on site: start to the returned date or today, whichever is first. */
export function daysOnSite(fromDate: string, returnedOn: string | null, today: string): number {
  const end = returnedOn && returnedOn < today ? returnedOn : today;
  return daysInclusive(fromDate, end);
}

export interface HireTerms {
  rateType: HireRateType;
  /** Daily rate, monthly rate, or the fixed amount. */
  rate: string;
  fromDate: string;
  returnedOn: string | null;
  /** Per month only: replaces the worked-out figure. */
  totalOverride: string | null;
}

/** What the hire costs so far (and what is owed before payments), to the cent, half up. */
export function hireCharge(h: HireTerms & { daysTicked: number }, today: string): string {
  switch (h.rateType) {
    case 'PER_DAY':
      return money(D(h.rate).times(h.daysTicked));
    case 'PER_MONTH':
      if (h.totalOverride) return money(D(h.totalOverride));
      return money(
        D(h.rate)
          .times(daysOnSite(h.fromDate, h.returnedOn, today))
          .dividedBy(30),
      );
    case 'FIXED':
      return today >= h.fromDate ? money(D(h.rate)) : '0.00';
  }
}

/** "Days used" as the Rented list shows it. */
export const daysUsed = (h: HireTerms & { daysTicked: number }, today: string): number =>
  h.rateType === 'PER_DAY' ? h.daysTicked : daysOnSite(h.fromDate, h.returnedOn, today);

/**
 * The last ticked day that payments cover: the first ceil(paid ÷ rate) days in date order.
 * A partly paid day counts as paid. Null when nothing is paid.
 */
export function paidUpTo(dates: string[], rate: string, paid: string): string | null {
  if (!D(rate).gt(0) || !D(paid).gt(0)) return null;
  const sorted = [...dates].sort();
  if (!sorted.length) return null;
  const n = D(paid).dividedBy(D(rate)).ceil().toNumber();
  return sorted[Math.min(n, sorted.length) - 1] ?? null;
}

export type DayRefusal = 'beforeStart' | 'afterReturned' | 'future' | 'locked' | 'outsideWindow';

export function canChangeDay(i: {
  date: string;
  fromDate: string;
  returnedOn: string | null;
  today: string;
  lockedThrough: string | null;
  isAdmin: boolean;
}): { ok: true } | { ok: false; reason: DayRefusal } {
  if (i.date < i.fromDate) return { ok: false, reason: 'beforeStart' };
  if (i.returnedOn && i.date > i.returnedOn) return { ok: false, reason: 'afterReturned' };
  if (i.date > i.today) return { ok: false, reason: 'future' };
  if (i.lockedThrough && i.date <= i.lockedThrough) return { ok: false, reason: 'locked' };
  if (!i.isAdmin && i.date < addDays(i.today, -(SUPERVISOR_DAY_WINDOW - 1)))
    return { ok: false, reason: 'outsideWindow' };
  return { ok: true };
}

/** A hire can be edited until anything is paid against it. */
export const isHireEditable = (paid: string): boolean => !D(paid).gt(0);
