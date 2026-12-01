import {
  cashFlow,
  collapseFlow,
  totalsByKind,
  stillOwedTotal,
  type AuditLine,
} from '@/lib/site-audit';
import { summariseCosts } from '@/lib/site-costs';
import { subMoney, sumMoney } from '@/lib/site-money';
import type { SiteAudit } from '@/server/services/site-audit.service';

/** A made-up audit for the PDF tests and for looking at the layout. No database. */
export function sampleAudit(opts: { wageLines?: number; empty?: boolean } = {}): SiteAudit {
  const lines: AuditLine[] = [];
  if (!opts.empty) {
    const day = (n: number) =>
      `2026-${String(10 + Math.floor((n - 1) / 28)).padStart(2, '0')}-${String(((n - 1) % 28) + 1).padStart(2, '0')}`;
    lines.push(
      {
        date: '2026-10-02',
        kind: 'CLIENT_PAYMENT',
        direction: 'in',
        ref: 'RCPT-00001',
        details: 'Advance (stage 1)',
        methodRef: 'Bank transfer · TT-7781',
        recordedBy: 'Kumari Perera',
        amount: '2500000.00',
      },
      {
        date: '2026-11-12',
        kind: 'CLIENT_PAYMENT',
        direction: 'in',
        ref: 'RCPT-00002',
        details: 'Extra work: retaining wall',
        methodRef: 'Cheque · 000123 · Commercial Bank · 10/11/2026',
        recordedBy: 'Kumari Perera',
        amount: '850000.50',
      },
    );
    const n = opts.wageLines ?? 12;
    for (let i = 1; i <= n; i += 1)
      lines.push({
        date: day(i),
        kind: 'WAGES',
        direction: 'out',
        ref: `WPAY-${String(i).padStart(5, '0')}`,
        details: `EMP-${String(i).padStart(4, '0')} Worker ${i} · PR-${String(1 + Math.floor(i / 10)).padStart(4, '0')}`,
        methodRef: 'Cash',
        recordedBy: 'Kumari Perera',
        amount: `${1000 + i * 37}.${String(i % 100).padStart(2, '0')}`,
        group: `PR-${String(1 + Math.floor(i / 10)).padStart(4, '0')}`,
        groupTitle: `Wages PR-${String(1 + Math.floor(i / 10)).padStart(4, '0')} — {n} payments`,
      });
    lines.push(
      {
        date: '2026-11-03',
        kind: 'SUPPLIER_DELIVERY',
        direction: 'out',
        ref: 'SPAY-00004',
        details: 'Lanka Sand & Metal (Pvt) Ltd → DEL-00012',
        methodRef: 'Bank transfer · TT-9912',
        recordedBy: 'Kumari Perera',
        amount: '184500.00',
        group: 'SPAY-00004',
        groupTitle: 'Supplier payment SPAY-00004 — {n} bills',
      },
      {
        date: '2026-11-05',
        kind: 'SUPPLIER_HIRE',
        direction: 'out',
        ref: 'SPAY-00005',
        details: 'Ceylon Rentals → HIRE-00003',
        methodRef: 'Cash',
        recordedBy: 'Kumari Perera',
        amount: '60000.00',
      },
      {
        date: '2026-11-08',
        kind: 'REPAIR',
        direction: 'out',
        ref: 'MCH-00007',
        details: 'Concrete mixer — replaced drum bearings',
        methodRef: 'Nimal Engineering',
        recordedBy: 'System',
        amount: '18500.00',
      },
      {
        date: '2026-10-20',
        kind: 'MACHINE_PURCHASE',
        direction: 'out',
        ref: 'MCH-00009',
        details: 'Vibrating roller',
        methodRef: '',
        recordedBy: 'Kumari Perera',
        amount: '450000.00',
        note: '(no purchase date)',
      },
      {
        date: '2026-11-09',
        kind: 'EXPENSE',
        direction: 'out',
        ref: 'EXP-00001',
        details: 'Fuel — diesel for the roller',
        methodRef: 'Cash',
        recordedBy: 'Kumari Perera',
        amount: '12500.00',
      },
      {
        date: '2026-11-10',
        kind: 'EXPENSE',
        direction: 'out',
        ref: 'EXP-00002',
        details: 'Food & tea',
        methodRef: 'Bank transfer · TT-99',
        recordedBy: 'Kumari Perera',
        amount: '3200.00',
      },
    );
  }
  const whole = cashFlow(lines, { from: null, to: null });
  const costs = summariseCosts(
    {
      labourInRuns: sumMoney(lines.filter((l) => l.kind === 'WAGES').map((l) => l.amount)),
      labourEstimated: '0',
      materials: '184500',
      transport: '0',
      repairs: '18500',
      machineHire: '60000',
      machinePurchase: '450000',
      expenses: '15700',
    },
    { totalDue: '3350000.50', received: whole.totalIn },
    '3000000',
    whole.totalOut,
  );
  const parts = { suppliers: '0.00', hires: '0.00', workers: '0.00', estimate: '0.00' };
  const flow = cashFlow(lines, { from: null, to: null });
  return {
    site: {
      id: '00000000-0000-4000-8000-000000000001',
      siteNo: 'SITE-0004',
      name: 'Mirissa beach villa',
      clientName: 'Mr. K. Weerasinghe',
    },
    period: { from: null, to: null },
    asAt: '2026-11-30',
    printedAt: '30/11/2026, 09:15',
    printedBy: 'Haritha',
    contractValue: '3000000.00',
    extraWork: '350000.50',
    costs,
    expensesByType: opts.empty
      ? []
      : [
          { typeId: 'a', typeName: 'Fuel', total: '12500.00' },
          { typeId: 'b', typeName: 'Food & tea', total: '3200.00' },
        ],
    allLines: lines,
    flow,
    flowRows: collapseFlow(flow.rows),
    totals: totalsByKind(lines),
    owed: {
      client: costs.outstanding,
      suppliers: [],
      hires: [],
      workers: [],
      estimate: '0.00',
      parts,
      total: stillOwedTotal(parts),
    },
    voided: opts.empty
      ? []
      : [
          {
            date: '2026-11-06',
            what: 'Client payment',
            ref: 'RCPT-00003',
            details: '',
            amount: '10000.00',
            amountNote: null,
            voidedBy: 'Kumari Perera',
            voidedAt: '07/11/2026, 10:02',
            reason: 'Entered twice by mistake',
          },
        ],
    corrections: opts.empty
      ? []
      : [
          {
            date: '2026-11-09',
            what: 'Expense edited',
            ref: 'EXP-00001',
            change: 'amount: Rs 12,000.00 → Rs 12,500.00',
            by: 'Kumari Perera',
            at: '09/11/2026, 16:20',
          },
        ],
    check: {
      totalIn: whole.totalIn,
      totalOut: whole.totalOut,
      closing: whole.closing,
      owed: subMoney(costs.total, costs.paidOut),
    },
  };
}
