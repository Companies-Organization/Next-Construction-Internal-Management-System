import { describe, expect, it } from 'vitest';
import { resolvePlan, siteTotals, stageStatus, sumMoney } from './site-money';

const pct = (p: string) => ({ basis: 'PERCENT' as const, percent: p });
const fixed = (a: string) => ({ basis: 'FIXED' as const, amount: a });

describe('resolvePlan', () => {
  it('splits a contract by percentages exactly', () => {
    expect(resolvePlan('10000000.00', [pct('30'), pct('25'), pct('25'), pct('20')])).toEqual({
      ok: true,
      amounts: ['3000000.00', '2500000.00', '2500000.00', '2000000.00'],
    });
  });

  it('puts rounding cents into the last percentage stage so the total matches', () => {
    const r = resolvePlan('100000.00', [pct('33.333'), pct('33.333'), pct('33.334')]);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.amounts).toEqual(['33333.00', '33333.00', '33334.00']);
      expect(sumMoney(r.amounts)).toBe('100000.00');
    }
    const odd = resolvePlan('1000.01', [pct('50'), pct('50')]);
    expect(odd.ok && sumMoney(odd.amounts)).toBe('1000.01');
  });

  it('rejects percentages that do not total 100%', () => {
    const r = resolvePlan('100000.00', [pct('30'), pct('30')]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/60%.*100%/);
  });

  it('accepts fixed stages that total the contract, rejects ones that do not', () => {
    expect(resolvePlan('500000.00', [fixed('200000'), fixed('300000')]).ok).toBe(true);
    const r = resolvePlan('500000.00', [fixed('200000'), fixed('250000')]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/Rs 450,000.00.*Rs 500,000.00/);
  });

  it('mixes fixed and percentage stages', () => {
    // 100,000 advance fixed + 50% + 50% of 1,000,000 = 1,100,000 ≠ 1,000,000
    expect(resolvePlan('1000000.00', [fixed('100000'), pct('50'), pct('50')]).ok).toBe(false);
    // 100,000 fixed + 45% + 45% = 1,000,000
    expect(resolvePlan('1000000.00', [fixed('100000'), pct('45'), pct('45')])).toEqual({
      ok: true,
      amounts: ['100000.00', '450000.00', '450000.00'],
    });
  });

  it('allows an empty plan', () => {
    expect(resolvePlan('100.00', [])).toEqual({ ok: true, amounts: [] });
  });
});

describe('stageStatus', () => {
  it('is Paid, Partly paid, Overdue or Pending', () => {
    expect(stageStatus('100.00', '100.00', null, '2026-11-25')).toBe('PAID');
    expect(stageStatus('100.00', '40.00', null, '2026-11-25')).toBe('PARTLY_PAID');
    expect(stageStatus('100.00', '40.00', '2026-11-01', '2026-11-25')).toBe('OVERDUE');
    expect(stageStatus('100.00', '0', '2026-12-01', '2026-11-25')).toBe('PENDING');
  });
});

describe('siteTotals', () => {
  it('adds variations and works out the outstanding balance', () => {
    expect(siteTotals('1000000.00', '50000.00', '300000.00', '800000.00')).toEqual({
      contractValue: '1000000.00',
      variations: '50000.00',
      totalDue: '1050000.00',
      received: '300000.00',
      outstanding: '750000.00',
      budget: '800000.00',
      receivedPercent: 29,
    });
  });
});
