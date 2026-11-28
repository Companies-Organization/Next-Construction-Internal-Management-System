import { describe, expect, it } from 'vitest';
import { planTaskSchema, taskDoneSchema, updatePlanTaskSchema } from './site-plan';

const siteId = '11111111-1111-4111-8111-111111111111';
const valid = {
  siteId,
  title: ' Lay foundation ',
  details: '',
  startDate: '2026-11-10',
  endDate: '2026-11-12',
  sortOrder: '',
};
const issues = (input: unknown) => {
  const r = planTaskSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => i.path.join('.'));
};

describe('planTaskSchema', () => {
  it('trims the title, turns empty details into null and defaults the order to 0', () => {
    const out = planTaskSchema.parse(valid);
    expect(out.title).toBe('Lay foundation');
    expect(out.details).toBeNull();
    expect(out.sortOrder).toBe(0);
  });

  it('accepts a one-day task (end = start)', () => {
    expect(issues({ ...valid, endDate: '2026-11-10' })).toEqual([]);
  });

  it('refuses an end before the start', () => {
    expect(issues({ ...valid, endDate: '2026-11-09' })).toContain('endDate');
  });

  it('needs a title of 2 to 150 characters', () => {
    expect(issues({ ...valid, title: ' ' })).toContain('title');
    expect(issues({ ...valid, title: 'a' })).toContain('title');
    expect(issues({ ...valid, title: 'ab' })).toEqual([]);
    expect(issues({ ...valid, title: 'x'.repeat(151) })).toContain('title');
  });

  it('needs both dates', () => {
    expect(issues({ ...valid, startDate: '' })).toContain('startDate');
    expect(issues({ ...valid, endDate: '' })).toContain('endDate');
  });

  it('keeps details to 1000 characters', () => {
    expect(issues({ ...valid, details: 'x'.repeat(1000) })).toEqual([]);
    expect(issues({ ...valid, details: 'x'.repeat(1001) })).toContain('details');
  });

  it('takes a whole sort order from 0 to 9999, typed or as text', () => {
    expect(planTaskSchema.parse({ ...valid, sortOrder: '12' }).sortOrder).toBe(12);
    expect(planTaskSchema.parse({ ...valid, sortOrder: 9999 }).sortOrder).toBe(9999);
    expect(issues({ ...valid, sortOrder: 10000 })).toContain('sortOrder');
    expect(issues({ ...valid, sortOrder: -1 })).toContain('sortOrder');
    expect(issues({ ...valid, sortOrder: '1.5' })).toContain('sortOrder');
  });
});

describe('updatePlanTaskSchema and taskDoneSchema', () => {
  it('an update names the task and has no site (the task decides the site)', () => {
    const { siteId: _omit, ...rest } = valid;
    void _omit;
    const out = updatePlanTaskSchema.parse({ ...rest, id: siteId });
    expect(out.id).toBe(siteId);
    expect('siteId' in out).toBe(false);
  });

  it('done needs a task id and a yes / no', () => {
    expect(taskDoneSchema.safeParse({ id: siteId, done: true }).success).toBe(true);
    expect(taskDoneSchema.safeParse({ id: 'x', done: true }).success).toBe(false);
    expect(taskDoneSchema.safeParse({ id: siteId }).success).toBe(false);
  });
});
