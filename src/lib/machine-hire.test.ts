import { describe, expect, it } from 'vitest';
import {
  canChangeDay,
  daysInclusive,
  daysOnSite,
  formatHireNo,
  hireCharge,
  isHireEditable,
  paidUpTo,
  SUPERVISOR_DAY_WINDOW,
} from './machine-hire';

const terms = {
  rateType: 'PER_DAY' as const,
  rate: '2500.00',
  fromDate: '2026-11-01',
  returnedOn: null,
  totalOverride: null,
  daysTicked: 0,
};

describe('daysInclusive', () => {
  it('counts days including both dates (same day 1; 01–10 Jan 10; 28 Feb–1 Mar 2028 3)', () => {
    expect(daysInclusive('2026-01-05', '2026-01-05')).toBe(1);
    expect(daysInclusive('2026-01-01', '2026-01-10')).toBe(10);
    expect(daysInclusive('2028-02-28', '2028-03-01')).toBe(3);
  });
  it('is 0 when the end is before the start', () => {
    expect(daysInclusive('2026-01-05', '2026-01-04')).toBe(0);
  });
});

describe('daysOnSite', () => {
  it('is 0 before the start, up to today while open, and up to the returned date once returned', () => {
    expect(daysOnSite('2026-11-10', null, '2026-11-09')).toBe(0);
    expect(daysOnSite('2026-11-10', null, '2026-11-10')).toBe(1);
    expect(daysOnSite('2026-11-01', null, '2026-11-30')).toBe(30);
    expect(daysOnSite('2026-11-01', '2026-11-05', '2026-11-30')).toBe(5);
    expect(daysOnSite('2026-11-01', '2026-11-05', '2026-11-03')).toBe(3);
  });
});

describe('hireCharge', () => {
  it('per day used: 3 days ticked × 2,500 = 7500.00; 0 days = 0.00', () => {
    expect(hireCharge({ ...terms, daysTicked: 3 }, '2026-11-30')).toBe('7500.00');
    expect(hireCharge(terms, '2026-11-30')).toBe('0.00');
  });
  it('per month: 90,000 for 31 days on site = 93000.00; 1 day of 100,000 = 3333.33; override wins', () => {
    const month = { ...terms, rateType: 'PER_MONTH' as const, rate: '90000.00' };
    expect(hireCharge(month, '2026-12-01')).toBe('93000.00');
    expect(hireCharge({ ...month, rate: '100000.00', fromDate: '2026-11-30' }, '2026-11-30')).toBe(
      '3333.33',
    );
    expect(hireCharge({ ...month, totalOverride: '81234.50' }, '2026-12-01')).toBe('81234.50');
  });
  it('per month stops growing once returned and is 0 before the start', () => {
    const month = { ...terms, rateType: 'PER_MONTH' as const, rate: '90000.00' };
    expect(hireCharge({ ...month, returnedOn: '2026-11-10' }, '2026-12-30')).toBe('30000.00');
    expect(hireCharge(month, '2026-10-31')).toBe('0.00');
  });
  it('rounds half up to the cent', () => {
    const month = {
      ...terms,
      rateType: 'PER_MONTH' as const,
      rate: '1.00',
      fromDate: '2026-11-01',
    };
    // 15 days: 15 / 30 = 0.50
    expect(hireCharge(month, '2026-11-15')).toBe('0.50');
    // 1 day of 0.15 = 0.005 -> 0.01
    expect(hireCharge({ ...month, rate: '0.15' }, '2026-11-01')).toBe('0.01');
  });
  it('fixed: the amount from the start date, 0 before it', () => {
    const fixed = { ...terms, rateType: 'FIXED' as const, rate: '45000.00' };
    expect(hireCharge(fixed, '2026-10-31')).toBe('0.00');
    expect(hireCharge(fixed, '2026-11-01')).toBe('45000.00');
    expect(hireCharge({ ...fixed, returnedOn: '2026-11-02' }, '2026-12-31')).toBe('45000.00');
  });
});

describe('paidUpTo', () => {
  const days = ['2026-11-03', '2026-11-01', '2026-11-02', '2026-11-05'];
  it('paid 5,000 at 2,500 → 2nd day; 5,001 → 3rd day (part-paid counts); 0 → none', () => {
    expect(paidUpTo(days, '2500.00', '5000.00')).toBe('2026-11-02');
    expect(paidUpTo(days, '2500.00', '5001.00')).toBe('2026-11-03');
    expect(paidUpTo(days, '2500.00', '0.00')).toBeNull();
  });
  it('never goes past the last ticked day', () => {
    expect(paidUpTo(days, '2500.00', '99999.00')).toBe('2026-11-05');
    expect(paidUpTo([], '2500.00', '100.00')).toBeNull();
  });
});

describe('canChangeDay', () => {
  const base = {
    date: '2026-11-28',
    fromDate: '2026-11-01',
    returnedOn: null,
    today: '2026-11-30',
    lockedThrough: null,
    isAdmin: false,
  };
  it('refuses before start, after returned, in the future, on/before paid-up-to, and outside the supervisor’s 7 days', () => {
    expect(canChangeDay(base)).toEqual({ ok: true });
    expect(canChangeDay({ ...base, date: '2026-10-31', isAdmin: true })).toEqual({
      ok: false,
      reason: 'beforeStart',
    });
    expect(canChangeDay({ ...base, returnedOn: '2026-11-20', isAdmin: true })).toEqual({
      ok: false,
      reason: 'afterReturned',
    });
    expect(canChangeDay({ ...base, date: '2026-12-01', isAdmin: true })).toEqual({
      ok: false,
      reason: 'future',
    });
    expect(canChangeDay({ ...base, lockedThrough: '2026-11-28', isAdmin: true })).toEqual({
      ok: false,
      reason: 'locked',
    });
    expect(canChangeDay({ ...base, date: '2026-11-23' })).toEqual({
      ok: false,
      reason: 'outsideWindow',
    });
  });
  it('the supervisor window is today and the 6 days before; the admin passes it', () => {
    expect(SUPERVISOR_DAY_WINDOW).toBe(7);
    expect(canChangeDay({ ...base, date: '2026-11-24' }).ok).toBe(true);
    expect(canChangeDay({ ...base, date: '2026-11-30' }).ok).toBe(true);
    expect(canChangeDay({ ...base, date: '2026-11-23' }).ok).toBe(false);
    expect(canChangeDay({ ...base, date: '2026-11-23', isAdmin: true }).ok).toBe(true);
  });
  it('a day after the locked date is fine', () => {
    expect(canChangeDay({ ...base, lockedThrough: '2026-11-27' }).ok).toBe(true);
  });
});

describe('isHireEditable', () => {
  it('editable only while nothing is paid', () => {
    expect(isHireEditable('0.00')).toBe(true);
    expect(isHireEditable('0.01')).toBe(false);
  });
});

describe('formatHireNo', () => {
  it('formats HIRE-00012', () => {
    expect(formatHireNo(12)).toBe('HIRE-00012');
  });
});
