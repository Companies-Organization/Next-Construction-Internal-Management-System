import { describe, expect, it } from 'vitest';
import {
  dayRate,
  formatAdvanceNo,
  formatPayRunNo,
  formatWagePaymentNo,
  linePayStatus,
  lineTotals,
  otRate,
  periodDays,
  workPay,
} from './payroll';

describe('rates', () => {
  it('uses the daily rate for daily wage and contract staff', () => {
    expect(dayRate('DAILY_WAGE', '3500.00')).toBe('3500.00');
    expect(dayRate('CONTRACT', '4000.00')).toBe('4000.00');
  });

  it('divides a monthly salary by 30', () => {
    expect(dayRate('MONTHLY', '90000.00')).toBe('3000.00');
    expect(dayRate('MONTHLY', '100000.00')).toBe('3333.33');
  });

  it('works out OT at 1.5 × the hourly rate unless a fixed rate is set', () => {
    expect(otRate('DAILY_WAGE', '3500.00', null)).toBe('656.25');
    expect(otRate('MONTHLY', '90000.00', null)).toBe('562.50');
    expect(otRate('DAILY_WAGE', '3500.00', '700.00')).toBe('700.00');
    expect(otRate('DAILY_WAGE', '3500.00', '0.00')).toBe('656.25');
  });
});

describe('workPay', () => {
  it('pays days and OT minutes', () => {
    expect(
      workPay({
        type: 'DAILY_WAGE',
        payRate: '3500.00',
        otRate: '656.25',
        paidDays: '5.50',
        otMinutes: 90,
      }),
    ).toEqual({ basicPay: '19250.00', otPay: '984.38', amount: '20234.38' });
  });

  it('pays a full month of 30 days exactly the salary', () => {
    expect(
      workPay({
        type: 'MONTHLY',
        payRate: '100000.00',
        otRate: '0.00',
        paidDays: '30.00',
        otMinutes: 0,
      }).basicPay,
    ).toBe('100000.00');
  });
});

describe('lineTotals', () => {
  const parts = [
    { basicPay: '10000.00', otPay: '500.00', amount: '10500.00' },
    { basicPay: '3500.00', otPay: '0.00', amount: '3500.00' },
  ];

  it('deducts the whole advance balance', () => {
    expect(lineTotals(parts, '5000.00')).toEqual({
      basicPay: '13500.00',
      otPay: '500.00',
      grossPay: '14000.00',
      advanceDeduction: '5000.00',
      netPay: '9000.00',
    });
  });

  it('never deducts more than the gross pay', () => {
    const t = lineTotals(parts, '20000.00');
    expect(t.advanceDeduction).toBe('14000.00');
    expect(t.netPay).toBe('0.00');
  });

  it('ignores a negative balance', () => {
    expect(lineTotals(parts, '-10.00').advanceDeduction).toBe('0.00');
  });
});

describe('helpers', () => {
  it('reports payment status', () => {
    expect(linePayStatus('1000.00', '0')).toBe('UNPAID');
    expect(linePayStatus('1000.00', '400.00')).toBe('PARTLY_PAID');
    expect(linePayStatus('1000.00', '1000.00')).toBe('PAID');
    expect(linePayStatus('0.00', '0')).toBe('PAID');
  });

  it('counts days in a period, both ends included', () => {
    expect(periodDays('2026-11-01', '2026-11-30')).toBe(30);
    expect(periodDays('2026-11-25', '2026-11-25')).toBe(1);
    expect(periodDays('2026-02-25', '2026-03-03')).toBe(7);
  });

  it('formats numbers', () => {
    expect(formatPayRunNo(7)).toBe('PR-0007');
    expect(formatWagePaymentNo(12)).toBe('PAY-00012');
    expect(formatAdvanceNo(3)).toBe('ADV-00003');
  });
});
