import { describe, expect, it } from 'vitest';
import type { SiteReport } from '@/server/services/site-costs.service';
import { buildSiteReport, reportFileName } from './site-report';

const site = { siteNo: 'SITE-0001', name: 'Test site', clientName: 'Test client' };
const MONEY = '#,##0.00';

const run = (payRunNo: string, workers: number) => ({
  payRunNo,
  periodFrom: '2026-11-01',
  periodTo: '2026-11-07',
  workers,
  paidDays: '2.5',
  amount: '8062.50',
});

const report = (budget: string | null, budgetUsedPercent: number | null) =>
  ({
    costs: {
      totalDue: '1000000.00',
      received: '0.00',
      outstanding: '1000000.00',
      labourInRuns: '16125.00',
      labourEstimated: '3000.00',
      materials: '63100.00',
      transport: '3000.00',
      repairs: '10000.00',
      total: '95225.00',
      budget,
      budgetUsedPercent,
      profit: '904775.00',
      cash: '-23000.00',
    },
    labourRuns: [run('PR-0001', 1), run('PR-0002', 2)],
    estimated: [
      {
        employeeNo: 'EMP-0001',
        employeeName: 'Test Worker',
        paidDays: '1',
        otMinutes: 90,
        amount: '3000.00',
      },
    ],
    deliveries: [
      {
        deliveryNo: 'DEL-00001',
        deliveryDate: '2026-11-20',
        supplierName: 'Test supplier',
        billNo: 'B-1',
        items: 'Sand 1 cube',
        transportCharge: '3000.00',
        total: '28000.00',
        balance: '18000.00',
        status: 'RECORDED',
        payStatus: 'PARTLY_PAID',
      },
    ],
    payments: [
      {
        receiptNo: 'RCPT-00001',
        paymentDate: '2026-11-21',
        forLabel: 'Advance',
        method: 'CASH',
        amount: '100000.00',
        status: 'RECORDED',
      },
    ],
    repairs: [
      {
        date: '2026-11-22',
        machineNo: 'MCH-0001',
        machineName: 'Mixer',
        description: 'Drum',
        vendor: null,
        cost: '5000.00',
      },
    ],
  }) as unknown as SiteReport;

const build = (budget: string | null = null, pct: number | null = null) =>
  buildSiteReport(site, report(budget, pct));

type Book = Awaited<ReturnType<typeof build>>;
const sheet = (wb: Book, name: string) => wb.getWorksheet(name)!;

/** The summary sheet as label → amount. */
const summary = (wb: Book) => {
  const rows = new Map<string, unknown>();
  sheet(wb, 'Summary').eachRow((row) =>
    rows.set(String(row.getCell(1).value), row.getCell(2).value),
  );
  return rows;
};

describe('site report', () => {
  it('says "No budget" when none is set', async () => {
    const labels = [...summary(await build()).keys()];

    expect(labels).toContain('No budget');
    expect(labels.join()).not.toContain('of budget used');
  });

  it('shows how much of a budget is used', async () => {
    const rows = summary(await build('200000.00', 48));

    expect(rows.get('Budget')).toBe(200000);
    expect([...rows.keys()]).toContain('48% of budget used');
  });

  it('counts one worker and more than one', async () => {
    const labour = sheet(await build(), 'Labour');

    expect(labour.getCell('C2').value).toBe('1 worker');
    expect(labour.getCell('C3').value).toBe('2 workers');
  });

  it('formats every money column, and no other', async () => {
    const wb = await build('200000.00', 48);
    /** Sheet name → headings of the columns with the money format. */
    const formatted = Object.fromEntries(
      wb.worksheets.map((ws) => [
        ws.name,
        Array.from({ length: ws.columnCount }, (_, i) => i + 1)
          .filter((i) => ws.getColumn(i).numFmt === MONEY)
          .map((i) => ws.getRow(1).getCell(i).value),
      ]),
    );

    expect(formatted).toEqual({
      Summary: ['Amount'],
      Labour: ['Amount'],
      Materials: ['Transport charge', 'Total', 'Balance'],
      'Client payments': ['Amount'],
      Repairs: ['Amount'],
    });
    expect(sheet(wb, 'Materials').getCell('H2').numFmt).toBe(MONEY);
  });

  it('keeps every amount', async () => {
    const wb = await build();
    /** Every number on a sheet, row by row. */
    const numbers = (name: string) => {
      const rows: number[][] = [];
      sheet(wb, name).eachRow((row) => {
        const found = (row.values as unknown[]).filter((v) => typeof v === 'number');
        if (found.length) rows.push(found);
      });
      return rows;
    };

    expect([...summary(wb)].filter((r): r is [string, number] => typeof r[1] === 'number')).toEqual(
      [
        ['Total due', 1000000],
        ['Received', 0],
        ['Outstanding', 1000000],
        ['Labour (pay runs)', 16125],
        ['Labour not yet in a pay run (estimated)', 3000],
        ['Materials', 63100],
        ['Transport', 3000],
        ['Machine repairs', 10000],
        ['Total cost', 95225],
        ['Estimated profit', 904775],
        ['Cash position', -23000],
      ],
    );
    // Paid days and amount for each pay run; paid days, OT hours and amount for the estimate.
    expect(numbers('Labour')).toEqual([
      [2.5, 8062.5],
      [2.5, 8062.5],
      [1, 1.5, 3000],
    ]);
    expect(numbers('Materials')).toEqual([[3000, 28000, 18000]]);
    expect(numbers('Client payments')).toEqual([[100000]]);
    expect(numbers('Repairs')).toEqual([[5000]]);
  });

  it('names the file with the date in Sri Lanka', () => {
    // 20:00 UTC on the 27th is already the 28th in Colombo.
    expect(reportFileName('SITE-0001', new Date('2026-11-27T20:00:00Z'))).toBe(
      'SITE-0001-report-2026-11-28.xlsx',
    );
  });
});
