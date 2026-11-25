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
