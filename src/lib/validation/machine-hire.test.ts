import { describe, expect, it } from 'vitest';
import { hireDaySchema, hireSchema, returnedSchema } from './machine-hire';

const ID = '11111111-1111-4111-8111-111111111111';
const ID2 = '22222222-2222-4222-8222-222222222222';
const base = {
  supplierId: ID,
  siteId: ID2,
  replacesMachineId: '',
  machineDescription: 'Excavator 20 ton',
  fromDate: '2026-11-01',
  rateType: 'PER_DAY',
  rate: '2500',
  totalOverride: '',
  billNo: '',
  billFileId: '',
  notes: '',
};
const issues = (r: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) => (r.success ? '' : r.error!.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('|'));

describe('hireSchema', () => {
  it('needs supplier, site, description, start, rate type, rate > 0; override only for per month; future start allowed', () => {
    const out = hireSchema.parse(base);
    expect(out).toMatchObject({ rate: '2500.00', replacesMachineId: null, totalOverride: null });
    expect(issues(hireSchema.safeParse({ ...base, supplierId: '' }))).toMatch(/supplierId/);
    expect(issues(hireSchema.safeParse({ ...base, siteId: '' }))).toMatch(/siteId/);
    expect(issues(hireSchema.safeParse({ ...base, machineDescription: ' ' }))).toMatch(
      /machineDescription/,
    );
    expect(issues(hireSchema.safeParse({ ...base, fromDate: '' }))).toMatch(/fromDate/);
    expect(issues(hireSchema.safeParse({ ...base, rateType: 'HOURLY' }))).toMatch(/rateType/);
    expect(issues(hireSchema.safeParse({ ...base, rate: '0' }))).toMatch(/rate: /);
    expect(issues(hireSchema.safeParse({ ...base, totalOverride: '1000' }))).toMatch(
      /totalOverride/,
    );
    const month = hireSchema.parse({ ...base, rateType: 'PER_MONTH', totalOverride: '81000' });
    expect(month.totalOverride).toBe('81000.00');
    expect(
      issues(hireSchema.safeParse({ ...base, rateType: 'PER_MONTH', totalOverride: '0' })),
    ).toMatch(/totalOverride/);
    expect(hireSchema.safeParse({ ...base, fromDate: '2099-01-01' }).success).toBe(true);
  });
});

describe('hireDaySchema', () => {
  const day = { hireId: ID, date: '2026-11-05', worked: true, hours: '', note: '' };
  it('day: hours > 0 and ≤ 24 or blank; note ≤ 200', () => {
    expect(hireDaySchema.parse(day)).toMatchObject({ hours: null, note: null });
    expect(hireDaySchema.parse({ ...day, hours: '6.5' }).hours).toBe('6.5');
    expect(hireDaySchema.parse({ ...day, hours: '24' }).hours).toBe('24');
    expect(hireDaySchema.safeParse({ ...day, hours: '0' }).success).toBe(false);
    expect(hireDaySchema.safeParse({ ...day, hours: '24.5' }).success).toBe(false);
    expect(hireDaySchema.safeParse({ ...day, hours: 'abc' }).success).toBe(false);
    expect(hireDaySchema.safeParse({ ...day, note: 'x'.repeat(201) }).success).toBe(false);
  });
});

describe('returnedSchema', () => {
  it('needs a date', () => {
    expect(returnedSchema.safeParse({ id: ID, returnedOn: '2026-11-05' }).success).toBe(true);
    expect(returnedSchema.safeParse({ id: ID, returnedOn: '' }).success).toBe(false);
  });
});
