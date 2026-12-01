import { describe, expect, it } from 'vitest';
import { addDays, colomboToday } from '../site-plan';
import { auditPeriodSchema } from './site-audit';

const TODAY = colomboToday();
const parse = (v: unknown) => auditPeriodSchema.safeParse(v);

describe('auditPeriodSchema', () => {
  it('both empty means the whole project', () => {
    expect(parse({})).toMatchObject({ success: true, data: { from: null, to: null } });
    expect(parse({ from: '', to: '' })).toMatchObject({ success: true });
  });
  it('accepts from <= to, and the same day', () => {
    expect(parse({ from: '2026-01-01', to: '2026-03-31' }).success).toBe(true);
    expect(parse({ from: '2026-03-31', to: '2026-03-31' }).success).toBe(true);
  });
  it('one date alone is an error on the empty one', () => {
    const a = parse({ from: '2026-01-01' });
    expect(a.success).toBe(false);
    expect(!a.success && a.error.issues[0]?.path).toEqual(['to']);
    const b = parse({ to: '2026-01-01' });
    expect(!b.success && b.error.issues[0]?.path).toEqual(['from']);
  });
  it('refuses a bad date, from after to, and a future to', () => {
    expect(parse({ from: '2026-13-45', to: '2026-12-01' }).success).toBe(false);
    expect(parse({ from: 'abc', to: '2026-01-01' }).success).toBe(false);
    const r = parse({ from: '2026-03-02', to: '2026-03-01' });
    expect(!r.success && r.error.issues[0]?.path).toEqual(['to']);
    expect(parse({ from: '2026-01-01', to: addDays(TODAY, 1) }).success).toBe(false);
    expect(parse({ from: '2026-01-01', to: TODAY }).success).toBe(true);
  });
});
