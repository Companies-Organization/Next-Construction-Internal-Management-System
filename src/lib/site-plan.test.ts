import { describe, expect, it } from 'vitest';
import {
  addDays,
  checkTaskInsideSite,
  colomboToday,
  dayPanel,
  dayWindow,
  groupByWeek,
  taskCoversDay,
  tasksForDay,
  weekAnchor,
  weekOf,
} from './site-plan';

const task = (
  id: string,
  startDate: string,
  endDate = startDate,
  extra: Partial<{ sortOrder: number; title: string; done: boolean }> = {},
) => ({
  id,
  title: extra.title ?? id,
  startDate,
  endDate,
  sortOrder: extra.sortOrder ?? 0,
  done: !!extra.done,
});

describe('dates in Colombo', () => {
  it('adds days across month and year ends and leap days', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-11-28', 0)).toBe('2026-11-28');
  });

  it('today is the Colombo date, which runs 5h30 ahead of UTC', () => {
    expect(colomboToday(new Date('2026-11-28T18:29:00Z'))).toBe('2026-11-28');
    expect(colomboToday(new Date('2026-11-28T18:30:00Z'))).toBe('2026-11-29');
    expect(colomboToday(new Date('2026-11-27T19:00:00Z'))).toBe('2026-11-28');
  });

  it('gives yesterday, today and tomorrow', () => {
    expect(dayWindow('2026-12-01')).toEqual({
      yesterday: '2026-11-30',
      today: '2026-12-01',
      tomorrow: '2026-12-02',
    });
  });
});

describe('which tasks cover a day', () => {
  const t = task('a', '2026-11-10', '2026-11-12');

  it('includes the first and last day, not the day before or after', () => {
    expect(taskCoversDay(t, '2026-11-09')).toBe(false);
    expect(taskCoversDay(t, '2026-11-10')).toBe(true);
    expect(taskCoversDay(t, '2026-11-11')).toBe(true);
    expect(taskCoversDay(t, '2026-11-12')).toBe(true);
    expect(taskCoversDay(t, '2026-11-13')).toBe(false);
  });

  it('a one-day task covers only its day', () => {
    const one = task('b', '2026-11-11');
    expect(tasksForDay([one], '2026-11-10')).toEqual([]);
    expect(tasksForDay([one], '2026-11-11')).toEqual([one]);
  });

  it('orders by sort order, then start date, then title', () => {
    const list = [
      task('c', '2026-11-11', '2026-11-11', { sortOrder: 2, title: 'Zinc' }),
      task('d', '2026-11-10', '2026-11-12', { sortOrder: 2, title: 'Bricks' }),
      task('e', '2026-11-11', '2026-11-11', { sortOrder: 1, title: 'Wiring' }),
      task('f', '2026-11-11', '2026-11-11', { sortOrder: 2, title: 'Alpha' }),
    ];
    expect(tasksForDay(list, '2026-11-11').map((x) => x.id)).toEqual(['e', 'd', 'f', 'c']);
  });
});

describe('yesterday / today / tomorrow panel', () => {
  const list = [
    task('before', '2026-11-20', '2026-11-26', { done: true }),
    task('yesterday', '2026-11-27', '2026-11-27', { done: true }),
    task('span', '2026-11-27', '2026-11-29'),
    task('today', '2026-11-28'),
    task('tomorrow', '2026-11-29'),
    task('later', '2026-12-05'),
  ];

  it('puts each task under every one of the three days it covers, with its done state', () => {
    const p = dayPanel(list, '2026-11-28');
    // same sort order and start date: by title
    expect(p.yesterday.map((x) => x.id)).toEqual(['span', 'yesterday']);
    expect(p.today.map((x) => x.id)).toEqual(['span', 'today']);
    expect(p.tomorrow.map((x) => x.id)).toEqual(['span', 'tomorrow']);
    expect(p.yesterday.find((x) => x.id === 'yesterday')!.done).toBe(true);
    expect(p.dates).toEqual({
      yesterday: '2026-11-27',
      today: '2026-11-28',
      tomorrow: '2026-11-29',
    });
  });

  it('is empty when nothing is planned around today', () => {
    const p = dayPanel(list, '2026-12-20');
    expect([p.yesterday, p.today, p.tomorrow]).toEqual([[], [], []]);
  });
});

describe('weeks', () => {
  it('counts from the site start date', () => {
    expect(weekOf('2026-11-02', '2026-11-02')).toBe(1);
    expect(weekOf('2026-11-02', '2026-11-08')).toBe(1);
    expect(weekOf('2026-11-02', '2026-11-09')).toBe(2);
    expect(weekOf('2026-11-02', '2027-01-31')).toBe(13);
  });

  it('anchors on the site start, or the first task when there is no start or a task is earlier', () => {
    const tasks = [task('a', '2026-11-10'), task('b', '2026-11-05')];
    expect(weekAnchor('2026-11-02', tasks)).toBe('2026-11-02');
    expect(weekAnchor(null, tasks)).toBe('2026-11-05');
    expect(weekAnchor('2026-11-09', tasks)).toBe('2026-11-05');
    expect(weekAnchor(null, [])).toBeNull();
    expect(weekAnchor('2026-11-02', [])).toBe('2026-11-02');
  });

  it('groups tasks by week, a long task in each week it touches, empty weeks left out', () => {
    const tasks = [
      task('wk1', '2026-11-03'),
      task('long', '2026-11-06', '2026-11-17'),
      task('wk4', '2026-11-24'),
    ];
    const weeks = groupByWeek(tasks, '2026-11-02', '2026-11-18');
    expect(weeks.map((w) => w.week)).toEqual([1, 2, 3, 4]);
    expect(weeks[0]).toMatchObject({ from: '2026-11-02', to: '2026-11-08' });
    expect(weeks.map((w) => w.tasks.map((x) => x.id))).toEqual([
      ['wk1', 'long'],
      ['long'],
      ['long'],
      ['wk4'],
    ]);
  });

  it('skips a week with no tasks and marks the week that holds today', () => {
    const tasks = [task('a', '2026-11-03'), task('b', '2026-11-17')];
    const weeks = groupByWeek(tasks, '2026-11-02', '2026-11-17');
    expect(weeks.map((w) => w.week)).toEqual([1, 3]);
    expect(weeks.map((w) => w.current)).toEqual([false, true]);
  });

  it('lists tasks in a week by start date, then sort order', () => {
    const tasks = [
      task('late', '2026-11-05', '2026-11-05', { sortOrder: 0 }),
      task('second', '2026-11-03', '2026-11-03', { sortOrder: 2 }),
      task('first', '2026-11-03', '2026-11-03', { sortOrder: 1 }),
    ];
    const [w] = groupByWeek(tasks, '2026-11-02', '2026-11-02');
    expect(w!.tasks.map((x) => x.id)).toEqual(['first', 'second', 'late']);
  });
});

describe('a task must lie inside the site dates', () => {
  const site = { startDate: '2026-11-02', expectedEndDate: '2027-02-02' };

  it('accepts the first and last day of the site', () => {
    expect(
      checkTaskInsideSite({ startDate: '2026-11-02', endDate: '2027-02-02' }, site),
    ).toBeNull();
  });
  it('refuses a start before the site start', () => {
    expect(checkTaskInsideSite({ startDate: '2026-11-01', endDate: '2026-11-03' }, site)).toBe(
      'beforeStart',
    );
  });
  it('refuses an end after the expected end', () => {
    expect(checkTaskInsideSite({ startDate: '2027-02-01', endDate: '2027-02-03' }, site)).toBe(
      'afterEnd',
    );
  });
  it('is free when the site has no dates', () => {
    const none = { startDate: null, expectedEndDate: null };
    expect(
      checkTaskInsideSite({ startDate: '2020-01-01', endDate: '2030-01-01' }, none),
    ).toBeNull();
    expect(
      checkTaskInsideSite(
        { startDate: '2020-01-01', endDate: '2030-01-01' },
        { ...none, startDate: '2020-01-01' },
      ),
    ).toBeNull();
  });
});
