import { describe, expect, it } from 'vitest';
import { budgetLevel, summariseCosts, wagePaidShare } from './site-costs';

describe('budgetLevel', () => {
  it('is null without a budget', () => {
    expect(budgetLevel('100.00', null)).toBeNull();
    expect(budgetLevel('100.00', '0.00')).toBeNull();
  });
  it('turns amber at 90% and red once over', () => {
    expect(budgetLevel('899.99', '1000.00')).toBe('OK');
    expect(budgetLevel('900.00', '1000.00')).toBe('NEAR');
    expect(budgetLevel('1000.00', '1000.00')).toBe('NEAR');
    expect(budgetLevel('1000.01', '1000.00')).toBe('OVER');
  });
});

describe('summariseCosts', () => {
  const parts = {
    labourInRuns: '25000',
    labourEstimated: '5000.50',
    materials: '101000',
    transport: '2500',
    repairs: '4000',
    machineHire: '0',
    machinePurchase: '0',
    expenses: '0',
  };
  it('adds up costs, budget use, profit and cash', () => {
    const s = summariseCosts(parts, { totalDue: '500000', received: '200000' }, '150000', '120000');
    expect(s.labour).toBe('30000.50');
    expect(s.total).toBe('137500.50');
    expect(s.budgetUsedPercent).toBe(92);
    expect(s.budgetLevel).toBe('NEAR');
    expect(s.outstanding).toBe('300000.00');
    expect(s.profit).toBe('362499.50');
    expect(s.cash).toBe('80000.00');
  });
  it('shows a loss as a negative profit', () => {
    const s = summariseCosts(parts, { totalDue: '100000', received: '0' }, null, '0');
    expect(s.profit).toBe('-37500.50');
    expect(s.budgetUsedPercent).toBeNull();
  });
});

describe('wagePaidShare', () => {
  it('shares what was paid (plus advance taken back) by site earnings', () => {
    expect(wagePaidShare('15000', '5000', '15000', '20000')).toBe('15000.00');
    expect(wagePaidShare('10000', '0', '5000', '20000')).toBe('2500.00');
    expect(wagePaidShare('100', '0', '0', '0')).toBe('0.00');
  });
});

describe('machine hire and machine purchase', () => {
  const parts = {
    labourInRuns: '0',
    labourEstimated: '0',
    materials: '0',
    transport: '0',
    repairs: '0',
    machineHire: '30000',
    machinePurchase: '500000',
    expenses: '0',
  };
  it('adds machine hire and machine purchase to total, budget use, profit', () => {
    const s = summariseCosts(parts, { totalDue: '1000000', received: '0' }, '1000000', '0');
    expect(s.machineHire).toBe('30000.00');
    expect(s.machinePurchase).toBe('500000.00');
    expect(s.total).toBe('530000.00');
    expect(s.budgetUsedPercent).toBe(53);
    expect(s.profit).toBe('470000.00');
  });
  it('hire bringing cost to exactly 90% → NEAR; 1 cent over 100% → OVER', () => {
    const at = (hire: string) =>
      summariseCosts(
        { ...parts, machinePurchase: '0', machineHire: hire },
        { totalDue: '0', received: '0' },
        '100000',
        '0',
      );
    expect(at('89999.99').budgetLevel).toBe('OK');
    expect(at('90000.00').budgetLevel).toBe('NEAR');
    expect(at('100000.00').budgetLevel).toBe('NEAR');
    expect(at('100000.01').budgetLevel).toBe('OVER');
  });
});

describe('site expenses', () => {
  const parts = {
    labourInRuns: '0',
    labourEstimated: '0',
    materials: '0',
    transport: '0',
    repairs: '0',
    machineHire: '0',
    machinePurchase: '0',
    expenses: '5000',
  };
  it('add to total, budget %, profit and paid out, and lower cash', () => {
    const s = summariseCosts(parts, { totalDue: '100000', received: '20000' }, '50000', '5000');
    expect(s.expenses).toBe('5000.00');
    expect(s.total).toBe('5000.00');
    expect(s.budgetUsedPercent).toBe(10);
    expect(s.profit).toBe('95000.00');
    expect(s.paidOut).toBe('5000.00');
    expect(s.cash).toBe('15000.00');
  });
  it('an expense bringing cost to exactly 90% → NEAR; 1 cent over 100% → OVER', () => {
    const at = (e: string) =>
      summariseCosts({ ...parts, expenses: e }, { totalDue: '0', received: '0' }, '100000', e);
    expect(at('89999.99').budgetLevel).toBe('OK');
    expect(at('90000.00').budgetLevel).toBe('NEAR');
    expect(at('100000.01').budgetLevel).toBe('OVER');
  });
});
