import { describe, expect, it } from 'vitest';
import { summariseCosts, wagePaidShare } from './site-costs';
import { sumMoney } from './site-money';
import {
  auditFileName,
  auditMismatch,
  AUDIT_OUT_KINDS,
  cashFlow,
  collapseFlow,
  correctionFields,
  periodLabel,
  splitWageShares,
  stillOwedTotal,
  totalsByKind,
  type AuditLine,
} from './site-audit';
import { formatExpenseNo } from './site-expenses';

const pay = (id: string, date: string, amount: string, paymentNo = id) => ({
  id,
  paymentNo,
  date,
  amount,
});

const line = (
  p: Partial<AuditLine> & Pick<AuditLine, 'date' | 'amount' | 'direction' | 'ref'>,
): AuditLine => ({
  kind: p.direction === 'in' ? 'CLIENT_PAYMENT' : 'EXPENSE',
  details: '',
  methodRef: '',
  recordedBy: 'Admin',
  ...p,
});

describe('splitWageShares', () => {
  it('puts the advance first at the pay run end, then payments by date; parts sum to wagePaidShare to the cent', () => {
    const shares = splitWageShares(
      { gross: '300.00', siteAmount: '100.00', advance: '0.00', periodTo: '2026-11-07' },
      [
        pay('c', '2026-11-12', '100.00'),
        pay('a', '2026-11-08', '100.00'),
        pay('b', '2026-11-10', '100.00'),
      ],
    );
    expect(shares.map((s) => s.amount)).toEqual(['33.33', '33.34', '33.33']);
    expect(shares.map((s) => s.paymentId)).toEqual(['a', 'b', 'c']);
    expect(sumMoney(shares.map((s) => s.amount))).toBe(
      wagePaidShare('300.00', '0.00', '100.00', '300.00'),
    );
  });

  it('dates the advance at periodTo and lists it before payments on the same day', () => {
    const shares = splitWageShares(
      { gross: '1000.00', siteAmount: '250.00', advance: '400.00', periodTo: '2026-11-07' },
      [pay('p1', '2026-11-07', '200.00'), pay('p2', '2026-11-15', '300.00')],
    );
    expect(shares[0]).toMatchObject({ kind: 'ADVANCE', date: '2026-11-07', amount: '100.00' });
    expect(shares.map((s) => s.kind)).toEqual(['ADVANCE', 'PAYMENT', 'PAYMENT']);
    expect(sumMoney(shares.map((s) => s.amount))).toBe('225.00');
    expect(wagePaidShare('500.00', '400.00', '250.00', '1000.00')).toBe('225.00');
  });

  it('gives no lines for gross 0, or with no payments and no advance; an advance alone is one line', () => {
    expect(
      splitWageShares({ gross: '0.00', siteAmount: '0.00', advance: '0.00', periodTo: 'x' }, [
        pay('p', '2026-11-08', '10.00'),
      ]),
    ).toEqual([]);
    expect(
      splitWageShares(
        { gross: '100.00', siteAmount: '50.00', advance: '0.00', periodTo: '2026-11-07' },
        [],
      ),
    ).toEqual([]);
    const one = splitWageShares(
      { gross: '100.00', siteAmount: '50.00', advance: '20.00', periodTo: '2026-11-07' },
      [],
    );
    expect(one).toHaveLength(1);
    expect(one[0]).toMatchObject({ kind: 'ADVANCE', amount: '10.00' });
  });

  it('shares of one line over 2 sites add up to advance + paid', () => {
    const a = { gross: '900.00', siteAmount: '300.00', advance: '100.00', periodTo: '2026-11-07' };
    const b = { ...a, siteAmount: '600.00' };
    const ps = [pay('p1', '2026-11-08', '333.33'), pay('p2', '2026-11-09', '100.00')];
    const total = sumMoney([
      ...splitWageShares(a, ps).map((s) => s.amount),
      ...splitWageShares(b, ps).map((s) => s.amount),
    ]);
    expect(total).toBe('533.33');
  });
});

describe('cashFlow', () => {
  const lines: AuditLine[] = [
    line({ date: '2026-11-01', direction: 'in', amount: '1000.00', ref: 'RCPT-1' }),
    line({ date: '2026-11-02', direction: 'out', amount: '300.00', ref: 'EXP-1' }),
    line({ date: '2026-11-05', direction: 'in', amount: '500.00', ref: 'RCPT-2' }),
    line({ date: '2026-11-09', direction: 'out', amount: '700.50', ref: 'EXP-2' }),
  ];

  it('without a period: opening 0, running balance after each line, closing = in − out', () => {
    const f = cashFlow(lines, { from: null, to: null });
    expect(f.opening).toBe('0.00');
    expect(f.rows.map((r) => r.balance)).toEqual(['1000.00', '700.00', '1200.00', '499.50']);
    expect(f.totalIn).toBe('1500.00');
    expect(f.totalOut).toBe('1000.50');
    expect(f.closing).toBe('499.50');
  });

  it('with from/to: before from is the opening, from and to days are in, after to is out', () => {
    const f = cashFlow(lines, { from: '2026-11-02', to: '2026-11-05' });
    expect(f.opening).toBe('1000.00');
    expect(f.rows.map((r) => r.ref)).toEqual(['EXP-1', 'RCPT-2']);
    expect(f.totalIn).toBe('500.00');
    expect(f.totalOut).toBe('300.00');
    expect(f.closing).toBe('1200.00');
    expect(f.rows.map((r) => r.balance)).toEqual(['700.00', '1200.00']);
  });

  it('on one date, money in comes before out, then by reference', () => {
    const f = cashFlow(
      [
        line({ date: '2026-11-01', direction: 'out', amount: '10.00', ref: 'B' }),
        line({ date: '2026-11-01', direction: 'out', amount: '10.00', ref: 'A' }),
        line({ date: '2026-11-01', direction: 'in', amount: '50.00', ref: 'Z' }),
      ],
      { from: null, to: null },
    );
    expect(f.rows.map((r) => r.ref)).toEqual(['Z', 'A', 'B']);
    expect(f.rows.map((r) => r.balance)).toEqual(['50.00', '40.00', '30.00']);
  });

  it('a range from the first line to the end closes where the whole project closes', () => {
    const all = cashFlow(lines, { from: null, to: null });
    const ranged = cashFlow(lines, { from: '2026-11-01', to: '2026-12-31' });
    expect(ranged.closing).toBe(all.closing);
  });
});

describe('collapseFlow', () => {
  it('adds the lines of one group on one date into one row and keeps the last balance', () => {
    const wage = (ref: string, amount: string, date = '2026-11-08') =>
      line({
        date,
        direction: 'out',
        amount,
        ref,
        kind: 'WAGES',
        group: 'PR-1',
        groupTitle: 'Wages PR-1 — {n} payments',
      });
    const f = cashFlow(
      [
        line({ date: '2026-11-01', direction: 'in', amount: '1000.00', ref: 'RCPT-1' }),
        wage('W1', '100.10'),
        wage('W2', '200.20'),
        wage('W3', '50.00', '2026-11-09'),
      ],
      { from: null, to: null },
    );
    const rows = collapseFlow(f.rows);
    expect(rows.map((r) => [r.amount, r.balance, r.count])).toEqual([
      ['1000.00', '1000.00', 1],
      ['300.30', '699.70', 2],
      ['50.00', '649.70', 1],
    ]);
    expect(rows[1]!.details).toBe('Wages PR-1 — 2 payments');
    expect(rows[2]!.ref).toBe('W3');
    expect(rows.at(-1)!.balance).toBe(f.closing);
  });
});

describe('totalsByKind', () => {
  it('sums each kind, missing kinds are 0.00, in and out are apart', () => {
    const t = totalsByKind([
      line({ date: '2026-11-01', direction: 'in', amount: '100.00', ref: 'a' }),
      line({ date: '2026-11-01', direction: 'out', amount: '30.10', ref: 'b', kind: 'EXPENSE' }),
      line({ date: '2026-11-01', direction: 'out', amount: '0.20', ref: 'c', kind: 'EXPENSE' }),
      line({ date: '2026-11-01', direction: 'out', amount: '5.00', ref: 'd', kind: 'REPAIR' }),
    ]);
    expect(t.in).toBe('100.00');
    expect(t.out).toBe('35.30');
    expect(t.byKind.EXPENSE).toBe('30.30');
    expect(t.byKind.REPAIR).toBe('5.00');
    expect(t.byKind.WAGES).toBe('0.00');
    for (const k of AUDIT_OUT_KINDS) expect(t.byKind[k]).toBeDefined();
  });
});

describe('stillOwed', () => {
  it('suppliers + hires + workers + estimate = total cost − paid out', () => {
    const parts = {
      labourInRuns: '1000.00',
      labourEstimated: '250.00',
      materials: '800.00',
      transport: '50.00',
      repairs: '100.00',
      machineHire: '600.00',
      machinePurchase: '900.00',
      expenses: '40.00',
    };
    const wages = '700.00';
    const supPaid = '300.00';
    const hirePaid = '200.00';
    const paidOut = sumMoney([wages, supPaid, hirePaid, '100.00', '900.00', '40.00']);
    const s = summariseCosts(parts, { totalDue: '9000', received: '5000' }, null, paidOut);
    const owed = stillOwedTotal({
      suppliers: sumMoney(['850.00', '-300.00']),
      hires: sumMoney(['600.00', '-200.00']),
      workers: sumMoney(['1000.00', '-700.00']),
      estimate: '250.00',
    });
    expect(owed).toBe(sumMoney([s.total, `-${s.paidOut}`]));
  });
});

describe('names', () => {
  it('builds the file name and the period label; expense numbers are EXP-00012', () => {
    expect(auditFileName('SITE-0004', { from: null, to: null }, '2026-11-30')).toBe(
      'SITE-0004-audit-all-2026-11-30.pdf',
    );
    expect(auditFileName('SITE-0004', { from: '2026-01-01', to: '2026-03-31' }, '2026-11-30')).toBe(
      'SITE-0004-audit-2026-01-01_2026-03-31.pdf',
    );
    expect(periodLabel({ from: '2026-01-01', to: '2026-03-31' }, 'Whole project')).toBe(
      '01/01/2026 – 31/03/2026',
    );
    expect(periodLabel({ from: null, to: null }, 'Whole project')).toBe('Whole project');
    expect(formatExpenseNo(12)).toBe('EXP-00012');
  });
});

describe('auditMismatch (the refuse-to-print check)', () => {
  const whole = { totalIn: '1000.00', totalOut: '400.00', closing: '600.00' };
  const site = { received: '1000.00', paidOut: '400.00', cash: '600.00', total: '900.00' };
  const owed = '500.00';

  it('is empty when every figure matches', () => {
    expect(auditMismatch(whole, site, owed)).toEqual([]);
  });
  it('names money in when it differs by one cent', () => {
    expect(auditMismatch({ ...whole, totalIn: '1000.01' }, site, owed)).toEqual(['in']);
  });
  it('names money out when it differs by one cent', () => {
    expect(auditMismatch({ ...whole, totalOut: '399.99' }, site, owed)).toEqual(['out']);
  });
  it('names the closing balance when it differs by one cent', () => {
    expect(auditMismatch({ ...whole, closing: '600.01' }, site, owed)).toEqual(['closing']);
  });
  it('names still owed when it is not total cost less paid out', () => {
    expect(auditMismatch(whole, site, '500.01')).toEqual(['owed']);
    expect(auditMismatch(whole, site, '499.99')).toEqual(['owed']);
  });
  it('lists every figure that differs', () => {
    expect(
      auditMismatch({ totalIn: '1.00', totalOut: '1.00', closing: '1.00' }, site, '0.00'),
    ).toEqual(['in', 'out', 'closing', 'owed']);
  });
});

describe('correctionFields', () => {
  it('an expense edit is a correction', () => {
    expect(
      correctionFields('SiteExpense', { amount: 'Rs 5,000.00' }, { amount: 'Rs 4,500.00' }),
    ).toEqual(['amount']);
  });
  it('a day tick on a hire is not; a changed rate or total is', () => {
    expect(
      correctionFields('MachineHire', { dayWorked: null }, { dayWorked: '10/11/2026' }),
    ).toEqual([]);
    expect(correctionFields('MachineHire', { rate: 'Rs 2,500' }, { rate: 'Rs 3,000' })).toEqual([
      'rate',
    ]);
    expect(correctionFields('MachineHire', { total: null }, { total: 'Rs 90,000.00' })).toEqual([
      'total',
    ]);
  });
  it('a first purchase charge or its removal is not; a price changed afterwards is', () => {
    const was = 'MCH-0001 Roller — Rs 100,000.00';
    const now = 'MCH-0001 Roller — Rs 90,000.00';
    expect(correctionFields('Site', { machinePurchase: null }, { machinePurchase: was })).toEqual(
      [],
    );
    expect(correctionFields('Site', { machinePurchase: was }, { machinePurchase: null })).toEqual(
      [],
    );
    expect(correctionFields('Site', { machinePurchase: was }, { machinePurchase: now })).toEqual([
      'machinePurchase',
    ]);
  });
});
