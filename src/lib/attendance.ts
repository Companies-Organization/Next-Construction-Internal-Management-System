/**
 * Working-day rules (agreed): 08:00–17:00 with a 60-minute lunch = 8 hours.
 * Hours beyond 8 on a full day are OT. A half day is half pay with no OT.
 * Times are "HH:MM" strings; all maths is in whole minutes (never floats).
 */
export const ATTENDANCE_STATUSES = ['PRESENT', 'HALF_DAY', 'ABSENT', 'LEAVE'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const DEFAULT_CHECK_IN = '08:00';
export const DEFAULT_CHECK_OUT = '17:00';
export const DEFAULT_BREAK_MINUTES = 60;
/** A half day defaults to the morning shift, no lunch break. */
export const DEFAULT_HALF_DAY_OUT = '12:00';
export const STANDARD_DAY_MINUTES = 8 * 60;

export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const toMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return h * 60 + m;
};

/** 510 → "8h 30m"; 480 → "8h"; 0 → "0h". */
export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export interface DayInput {
  status: AttendanceStatus;
  checkIn: string | null;
  checkOut: string | null;
  breakMinutes: number;
}

export interface DayResult {
  /** Paid minutes worked (after the break); null while still checked in. */
  workedMinutes: number | null;
  otMinutes: number;
  /** Share of a day's pay: 1, 0.5 or 0. */
  dayFraction: '1.00' | '0.50' | '0.00';
}

export function computeDay(d: DayInput): DayResult {
  if (d.status === 'ABSENT' || d.status === 'LEAVE')
    return { workedMinutes: 0, otMinutes: 0, dayFraction: '0.00' };
  const worked =
    d.checkIn && d.checkOut
      ? Math.max(0, toMinutes(d.checkOut) - toMinutes(d.checkIn) - d.breakMinutes)
      : null;
  if (d.status === 'HALF_DAY') return { workedMinutes: worked, otMinutes: 0, dayFraction: '0.50' };
  return {
    workedMinutes: worked,
    otMinutes: worked === null ? 0 : Math.max(0, worked - STANDARD_DAY_MINUTES),
    dayFraction: '1.00',
  };
}

/** Problems with a day's entry, keyed by field (empty when valid). */
export function checkDay(
  d: DayInput,
  isPastDay: boolean,
): Partial<Record<'checkIn' | 'checkOut' | 'breakMinutes', string>> {
  const e: Partial<Record<'checkIn' | 'checkOut' | 'breakMinutes', string>> = {};
  if (d.status === 'ABSENT' || d.status === 'LEAVE') return e;
  if (d.checkIn && !TIME_RE.test(d.checkIn)) e.checkIn = 'Use HH:MM';
  if (d.checkOut && !TIME_RE.test(d.checkOut)) e.checkOut = 'Use HH:MM';
  if (d.breakMinutes < 0 || d.breakMinutes > 240 || !Number.isInteger(d.breakMinutes))
    e.breakMinutes = '0–240 minutes';
  if (d.status === 'PRESENT' && !d.checkIn) e.checkIn = 'Enter the check-in time';
  if (d.status === 'PRESENT' && isPastDay && !d.checkOut) e.checkOut = 'Enter the check-out time';
  if (d.checkOut && !d.checkIn) e.checkIn = 'Enter the check-in time';
  if (d.checkIn && d.checkOut && TIME_RE.test(d.checkIn) && TIME_RE.test(d.checkOut)) {
    const span = toMinutes(d.checkOut) - toMinutes(d.checkIn);
    if (span <= 0) e.checkOut = 'Must be after check-in';
    else if (d.breakMinutes >= span) e.breakMinutes = 'Break is longer than the time on site';
  }
  return e;
}

/** What an employee is doing today (computed, never stored). */
export type TodayStatus =
  'WORKING' | 'DONE_FOR_DAY' | 'ASSIGNED_NOT_IN' | 'NOT_WORKING' | 'AVAILABLE';
export const TODAY_STATUSES: readonly TodayStatus[] = [
  'WORKING',
  'DONE_FOR_DAY',
  'ASSIGNED_NOT_IN',
  'NOT_WORKING',
  'AVAILABLE',
];

export function todayStatus(input: {
  assignedToday: boolean;
  attendance: { status: AttendanceStatus; checkIn: string | null; checkOut: string | null } | null;
}): TodayStatus {
  const a = input.attendance;
  if (a) {
    if (a.status === 'ABSENT' || a.status === 'LEAVE') return 'NOT_WORKING';
    return a.checkIn && !a.checkOut ? 'WORKING' : 'DONE_FOR_DAY';
  }
  return input.assignedToday ? 'ASSIGNED_NOT_IN' : 'AVAILABLE';
}
