/**
 * The work plan of a site: tasks with a start and an end date (a one-day task has both the same),
 * shown by week from the site start and as a yesterday / today / tomorrow panel.
 * Dates are `YYYY-MM-DD` strings and "today" is the Colombo date. No I/O, no time zones in the
 * maths: a date is just a day number.
 */
import { APP_TZ } from '@/lib/format';

export const MAX_TASK_TITLE = 150;
export const MAX_TASK_DETAILS = 1000;
export const MAX_SORT_ORDER = 9999;

/** What the plan screens need of a task (staff and portal alike). */
export interface PlanTaskCore {
  id: string;
  title: string;
  details: string | null;
  startDate: string;
  endDate: string;
  done: boolean;
  doneAt: string | null;
}

interface Dated {
  startDate: string;
  endDate: string;
}
interface Orderable extends Dated {
  title: string;
  sortOrder: number;
}

const DAY_MS = 86_400_000;
const dayNumber = (date: string): number => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
};

export function addDays(date: string, days: number): string {
  return new Date((dayNumber(date) + days) * DAY_MS).toISOString().slice(0, 10);
}

/** Today's date in Colombo. */
export const colomboToday = (now: Date = new Date()): string =>
  now.toLocaleDateString('en-CA', { timeZone: APP_TZ });

export function dayWindow(today: string): { yesterday: string; today: string; tomorrow: string } {
  return { yesterday: addDays(today, -1), today, tomorrow: addDays(today, 1) };
}

export const taskCoversDay = (task: Dated, date: string): boolean =>
  task.startDate <= date && date <= task.endDate;

/** Sort order, then start date, then title. */
const byOrder = (a: Orderable, b: Orderable): number =>
  a.sortOrder - b.sortOrder ||
  a.startDate.localeCompare(b.startDate) ||
  a.title.localeCompare(b.title);

/** Start date first (for week lists), then sort order, then title. */
const byStart = (a: Orderable, b: Orderable): number =>
  a.startDate.localeCompare(b.startDate) ||
  a.sortOrder - b.sortOrder ||
  a.title.localeCompare(b.title);

export const tasksForDay = <T extends Orderable>(tasks: T[], date: string): T[] =>
  tasks.filter((t) => taskCoversDay(t, date)).sort(byOrder);

export interface DayPanel<T> {
  dates: { yesterday: string; today: string; tomorrow: string };
  yesterday: T[];
  today: T[];
  tomorrow: T[];
}

export function dayPanel<T extends Orderable>(tasks: T[], today: string): DayPanel<T> {
  const dates = dayWindow(today);
  return {
    dates,
    yesterday: tasksForDay(tasks, dates.yesterday),
    today: tasksForDay(tasks, dates.today),
    tomorrow: tasksForDay(tasks, dates.tomorrow),
  };
}

/** Weeks count from the site start; a task that starts earlier (or no start date) moves it back. */
export function weekAnchor(
  siteStart: string | null,
  tasks: { startDate: string }[],
): string | null {
  const first = tasks.reduce<string | null>(
    (min, t) => (min === null || t.startDate < min ? t.startDate : min),
    null,
  );
  if (siteStart && (first === null || siteStart <= first)) return siteStart;
  return first;
}

/** Week 1 starts on the anchor date. */
export const weekOf = (anchor: string, date: string): number =>
  Math.floor((dayNumber(date) - dayNumber(anchor)) / 7) + 1;

export interface PlanWeek<T> {
  week: number;
  from: string;
  to: string;
  /** The week that holds today. */
  current: boolean;
  tasks: T[];
}

/** Each task is listed in every week it touches; weeks with no task are left out. */
export function groupByWeek<T extends Orderable>(
  tasks: T[],
  anchor: string,
  today: string,
): PlanWeek<T>[] {
  const byWeek = new Map<number, T[]>();
  for (const task of tasks) {
    for (let w = weekOf(anchor, task.startDate); w <= weekOf(anchor, task.endDate); w++) {
      byWeek.set(w, [...(byWeek.get(w) ?? []), task]);
    }
  }
  return [...byWeek.entries()]
    .sort(([a], [b]) => a - b)
    .map(([week, list]) => {
      const from = addDays(anchor, (week - 1) * 7);
      const to = addDays(from, 6);
      return { week, from, to, current: from <= today && today <= to, tasks: list.sort(byStart) };
    });
}

export type TaskDateProblem = 'beforeStart' | 'afterEnd';

/** A task must lie inside the site's start and expected end dates, when they are set. */
export function checkTaskInsideSite(
  task: Dated,
  site: { startDate: string | null; expectedEndDate: string | null },
): TaskDateProblem | null {
  if (site.startDate && task.startDate < site.startDate) return 'beforeStart';
  if (site.expectedEndDate && task.endDate > site.expectedEndDate) return 'afterEnd';
  return null;
}
