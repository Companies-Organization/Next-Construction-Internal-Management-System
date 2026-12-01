import { describe, expect, it } from 'vitest';
import { addDays, colomboToday } from '../site-plan';
import { expenseSchema, updateExpenseSchema, voidExpenseSchema } from './site-expense';

const TODAY = colomboToday();
const TOMORROW = addDays(TODAY, 1);
const ok = {
  siteId: '11111111-1111-4111-8111-111111111111',
  typeId: '22222222-2222-4222-8222-222222222222',
  date: addDays(TODAY, -1),
  amount: '5000',
  method: 'CASH',
};
const parse = (v: unknown) => expenseSchema.safeParse(v);
const fields = (v: unknown) => {
  const r = parse(v);
  return r.success ? [] : r.error.issues.map((i) => String(i.path[0]));
};

describe('expenseSchema', () => {
  it('accepts a valid expense and normalises the amount; optional parts become null', () => {
    const r = parse(ok);
    expect(r).toMatchObject({
      success: true,
      data: { amount: '5000.00', referenceNo: null, notes: null, billFileId: null },
    });
  });
  it('needs site, type, date, amount and method', () => {
    expect(fields({})).toEqual(
      expect.arrayContaining(['siteId', 'typeId', 'date', 'amount', 'method']),
    );
  });
  it('refuses an amount of 0', () => {
    expect(fields({ ...ok, amount: '0' })).toEqual(['amount']);
    expect(fields({ ...ok, amount: '0.00' })).toEqual(['amount']);
  });
  it('limits the note to 300 and the reference to 60', () => {
    expect(fields({ ...ok, notes: 'x'.repeat(301) })).toEqual(['notes']);
    expect(parse({ ...ok, notes: 'x'.repeat(300) }).success).toBe(true);
    expect(fields({ ...ok, referenceNo: 'x'.repeat(61) })).toEqual(['referenceNo']);
    expect(parse({ ...ok, referenceNo: 'x'.repeat(60) }).success).toBe(true);
  });
  it('refuses a future date, allows today', () => {
    expect(fields({ ...ok, date: TOMORROW })).toEqual(['date']);
    expect(parse({ ...ok, date: TODAY }).success).toBe(true);
  });
  it('refuses a method that is not cash, bank transfer or cheque', () => {
    expect(fields({ ...ok, method: 'CARD' })).toEqual(['method']);
  });
  it('takes an optional bill file id', () => {
    const id = '33333333-3333-4333-8333-333333333333';
    expect(parse({ ...ok, billFileId: id })).toMatchObject({ data: { billFileId: id } });
    expect(fields({ ...ok, billFileId: 'nope' })).toEqual(['billFileId']);
  });
});

describe('updateExpenseSchema and voidExpenseSchema', () => {
  it('edit needs the id and has no site', () => {
    const { siteId: _s, ...rest } = ok;
    expect(updateExpenseSchema.safeParse(rest).success).toBe(false);
    expect(
      updateExpenseSchema.safeParse({ id: '44444444-4444-4444-8444-444444444444', ...rest })
        .success,
    ).toBe(true);
  });
  it('void needs a reason', () => {
    const id = '44444444-4444-4444-8444-444444444444';
    expect(voidExpenseSchema.safeParse({ id, reason: '' }).success).toBe(false);
    expect(voidExpenseSchema.safeParse({ id, reason: 'Wrong site' }).success).toBe(true);
  });
});
