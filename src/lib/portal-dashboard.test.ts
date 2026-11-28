import { describe, expect, it } from 'vitest';
import { buildPortalDashboard, type DashboardSiteInput } from './portal-dashboard';

const TODAY = '2026-11-28';

function site(over: Partial<DashboardSiteInput> = {}): DashboardSiteInput {
  return {
    id: 's1',
    siteNo: 'SITE-0001',
    name: 'House',
    status: 'IN_PROGRESS',
    totals: {
      totalDue: '1000000.00',
      received: '300000.00',
      outstanding: '700000.00',
      receivedPercent: 30,
    },
    stages: [],
    tasks: [],
    tasksToday: 0,
    pendingRequests: 0,
    progress: [],
    ...over,
  };
}

describe('buildPortalDashboard', () => {
  it('adds money across projects as exact decimals', () => {
    const d = buildPortalDashboard(
      [
        site(),
        site({
          id: 's2',
          status: 'NOT_STARTED',
          totals: { totalDue: '0.30', received: '0.10', outstanding: '0.20', receivedPercent: 33 },
        }),
      ],
      TODAY,
    );
    expect(d.totalDue).toBe('1000000.30');
    expect(d.received).toBe('300000.10');
    expect(d.outstanding).toBe('700000.20');
    expect(d.receivedPercent).toBe(30);
    expect(d.projects).toEqual({ total: 2, inProgress: 1, notStarted: 1, completed: 0 });
  });

  it('gives 0 % paid when nothing is due, and no work % without a plan', () => {
    const d = buildPortalDashboard(
      [
        site({
          totals: { totalDue: '0.00', received: '0.00', outstanding: '0.00', receivedPercent: 0 },
        }),
      ],
      TODAY,
    );
    expect(d.receivedPercent).toBe(0);
    expect(d.work.percent).toBeNull();
    expect(d.rows[0]?.workPercent).toBeNull();
  });

  it('counts a task that shows in two weeks once', () => {
    const d = buildPortalDashboard(
      [
        site({
          tasks: [
            { id: 't1', done: true },
            { id: 't1', done: true },
            { id: 't2', done: false },
          ],
          tasksToday: 1,
        }),
      ],
      TODAY,
    );
    expect(d.work).toEqual({ total: 2, done: 1, percent: 50, today: 1 });
    expect(d.rows[0]?.workPercent).toBe(50);
  });

  it("adds labourers only from today's records, null when none", () => {
    const progress = [
      { workDate: TODAY, description: 'Slab', labourerCount: 5 },
      { workDate: '2026-11-27', description: 'Walls', labourerCount: 9 },
    ];
    const d = buildPortalDashboard(
      [site({ progress }), site({ id: 's2', progress: [{ ...progress[1]! }] })],
      TODAY,
    );
    expect(d.labourersToday).toBe(5);
    expect(d.lastUpdate).toBe(TODAY);
    expect(buildPortalDashboard([site()], TODAY).labourersToday).toBeNull();
  });

  it('lists unpaid stages with a due date, soonest first, overdue marked', () => {
    const d = buildPortalDashboard(
      [
        site({
          stages: [
            { name: 'Paid', balance: '0.00', status: 'PAID', dueDate: '2026-10-01' },
            { name: 'Late', balance: '100.00', status: 'OVERDUE', dueDate: '2026-11-01' },
            { name: 'No date', balance: '50.00', status: 'PENDING', dueDate: null },
            { name: 'Next', balance: '200.00', status: 'PENDING', dueDate: '2026-12-15' },
          ],
        }),
      ],
      TODAY,
    );
    expect(d.paymentsDue.map((p) => [p.stage, p.overdue])).toEqual([
      ['Late', true],
      ['Next', false],
    ]);
  });

  it('shows the 5 newest progress records across projects', () => {
    const days = ['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23'];
    const p = (d: string) => ({ workDate: d, description: d, labourerCount: 1 });
    const d = buildPortalDashboard(
      [
        site({ progress: days.map(p).reverse() }),
        site({ id: 's2', progress: [p('2026-11-25'), p('2026-11-19')] }),
      ],
      TODAY,
    );
    expect(d.latest.map((l) => l.workDate)).toEqual([
      '2026-11-25',
      '2026-11-23',
      '2026-11-22',
      '2026-11-21',
      '2026-11-20',
    ]);
    expect(d.latest[0]?.siteId).toBe('s2');
  });
});
