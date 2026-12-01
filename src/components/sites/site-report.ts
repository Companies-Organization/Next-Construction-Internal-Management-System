import { APP_TZ, formatDate } from '@/lib/format';
import { t } from '@/lib/strings/en';
import type { SiteReport } from '@/server/services/site-costs.service';

const C = t.siteCosts;
const R = C.reportCols;
const n = (v: string) => Number(v);
/** Thousands separators, 2 decimals. */
const MONEY_FORMAT = '#,##0.00';

type ReportSite = { siteNo: string; name: string; clientName: string };
type Column = { header: string; width: number; money?: boolean };

/** The site report workbook. exceljs loads on demand. */
export async function buildSiteReport(site: ReportSite, r: SiteReport) {
  const { Workbook } = await import('exceljs');
  const wb = new Workbook();
  wb.created = new Date();

  const sheet = (name: string, cols: Column[], rows: unknown[][]) => {
    const ws = wb.addWorksheet(name);
    ws.columns = cols.map((c) => ({ header: c.header, width: c.width }));
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    for (const row of rows) ws.addRow(row);
    cols.forEach((c, i) => {
      if (c.money) ws.getColumn(i + 1).numFmt = MONEY_FORMAT;
    });
    return ws;
  };

  const c = r.costs;
  const summary = sheet(
    C.sheets.summary,
    [
      { header: R.item, width: 36 },
      { header: R.amount, width: 18, money: true },
    ],
    [
      [`${site.siteNo} · ${site.name}`, null],
      [site.clientName, null],
      [],
      [t.sites.money.totalDue, n(c.totalDue)],
      [t.sites.money.received, n(c.received)],
      [t.sites.money.outstanding, n(c.outstanding)],
      [],
      [C.labourInRuns, n(c.labourInRuns)],
      [`${C.labourEstimated} (${C.estimated})`, n(c.labourEstimated)],
      [C.materials, n(c.materials)],
      [C.transport, n(c.transport)],
      [C.repairs, n(c.repairs)],
      [C.machineHire, n(c.machineHire)],
      [C.machinePurchase, n(c.machinePurchase)],
      [C.expenses, n(c.expenses)],
      ...r.expensesByType.map((e) => [`   ${e.typeName}`, n(e.total)]),
      [C.total, n(c.total)],
      [],
      [C.budget, c.budget ? n(c.budget) : null],
      [c.budget ? C.budgetUsed(c.budgetUsedPercent ?? 0) : C.noBudgetShort, null],
      [Number(c.profit) < 0 ? C.loss : C.profit, n(c.profit)],
      [C.cash, n(c.cash)],
    ],
  );
  summary.eachRow((row) => {
    if (row.getCell(1).value === C.total) row.font = { bold: true };
  });

  sheet(
    C.sheets.labour,
    [
      { header: R.payRun, width: 14 },
      { header: R.period, width: 26 },
      { header: R.employee, width: 26 },
      { header: R.days, width: 10 },
      { header: R.otHours, width: 10 },
      { header: R.amount, width: 16, money: true },
    ],
    [
      ...r.labourRuns.map((l) => [
        l.payRunNo,
        `${formatDate(l.periodFrom)} – ${formatDate(l.periodTo)}`,
        R.workerCount(l.workers),
        n(l.paidDays),
        null,
        n(l.amount),
      ]),
      ...r.estimated.map((e) => [
        R.notInRun,
        null,
        `${e.employeeNo} ${e.employeeName}`,
        n(e.paidDays),
        Math.round((e.otMinutes / 60) * 100) / 100,
        n(e.amount),
      ]),
    ],
  );

  sheet(
    C.sheets.materials,
    [
      { header: t.deliveries.f.deliveryNo, width: 12 },
      { header: R.date, width: 12 },
      { header: t.deliveries.f.supplier, width: 26 },
      { header: t.deliveries.f.billNo, width: 12 },
      { header: t.deliveries.f.items, width: 44 },
      { header: t.deliveries.f.transport, width: 14, money: true },
      { header: t.deliveries.f.total, width: 16, money: true },
      { header: t.deliveries.f.balance, width: 16, money: true },
      { header: R.status, width: 12 },
    ],
    r.deliveries.map((d) => [
      d.deliveryNo,
      formatDate(d.deliveryDate),
      d.supplierName,
      d.billNo,
      d.items,
      n(d.transportCharge),
      n(d.total),
      n(d.balance),
      d.status === 'VOIDED' ? t.deliveries.statuses.VOIDED : t.deliveries.payStatuses[d.payStatus],
    ]),
  );

  sheet(
    C.sheets.payments,
    [
      { header: R.receipt, width: 14 },
      { header: R.date, width: 12 },
      { header: R.for, width: 28 },
      { header: R.method, width: 14 },
      { header: R.amount, width: 16, money: true },
      { header: R.status, width: 12 },
    ],
    r.payments.map((p) => [
      p.receiptNo,
      formatDate(p.paymentDate),
      p.forLabel,
      t.sites.payments.methods[p.method],
      n(p.amount),
      t.payroll.paymentStatuses[p.status],
    ]),
  );

  sheet(
    C.sheets.repairs,
    [
      { header: R.date, width: 12 },
      { header: R.machine, width: 26 },
      { header: R.description, width: 36 },
      { header: R.vendor, width: 20 },
      { header: R.amount, width: 14, money: true },
    ],
    r.repairs.map((x) => [
      formatDate(x.date),
      `${x.machineNo} ${x.machineName}`,
      x.description,
      x.vendor,
      n(x.cost),
    ]),
  );

  sheet(
    C.sheets.machineHire,
    [
      { header: R.hireNo, width: 12 },
      { header: R.owner, width: 26 },
      { header: R.machine, width: 28 },
      { header: R.since, width: 12 },
      { header: R.returned, width: 12 },
      { header: R.rateType, width: 14 },
      { header: R.rate, width: 14, money: true },
      { header: R.daysUsed, width: 10 },
      { header: R.costSoFar, width: 16, money: true },
      { header: R.paid, width: 16, money: true },
      { header: R.owed, width: 16, money: true },
      { header: R.status, width: 12 },
    ],
    r.hires.map((h) => [
      h.hireNo,
      h.supplierName,
      h.machineDescription,
      formatDate(h.fromDate),
      formatDate(h.returnedOn),
      t.machineHires.rateTypes[h.rateType] ?? h.rateType,
      n(h.rate),
      h.daysUsed,
      n(h.charge),
      n(h.paid),
      n(h.owed),
      h.status === 'VOIDED' ? t.deliveries.statuses.VOIDED : t.deliveries.statuses.RECORDED,
    ]),
  );

  sheet(
    C.sheets.machinePurchase,
    [
      { header: R.machine, width: 30 },
      { header: R.boughtOn, width: 14 },
      { header: R.price, width: 16, money: true },
    ],
    r.purchases.map((p) => [
      `${p.machineNo} ${p.machineName}`,
      formatDate(p.purchaseDate),
      n(p.price),
    ]),
  );

  sheet(
    C.sheets.expenses,
    [
      { header: R.expenseNo, width: 12 },
      { header: R.date, width: 12 },
      { header: R.type, width: 24 },
      { header: R.amount, width: 16, money: true },
      { header: R.method, width: 14 },
      { header: R.reference, width: 18 },
      { header: R.note, width: 30 },
      { header: R.recordedBy, width: 20 },
      { header: R.status, width: 12 },
    ],
    r.expenses.map((e) => [
      e.expenseNo,
      formatDate(e.date),
      e.typeName,
      n(e.amount),
      t.siteExpenses.methods[e.method],
      e.referenceNo,
      e.notes,
      e.recordedByName ?? t.siteAudit.system,
      e.status === 'VOIDED' ? t.siteExpenses.statuses.VOIDED : t.siteExpenses.statuses.RECORDED,
    ]),
  );

  return wb;
}

/** Dated with today in Sri Lanka, not in UTC. */
export const reportFileName = (siteNo: string, now: Date): string =>
  `${siteNo}-report-${now.toLocaleDateString('en-CA', { timeZone: APP_TZ })}.xlsx`;

/** Builds the site report in the browser and downloads it. */
export async function downloadSiteReport(site: ReportSite, r: SiteReport) {
  const wb = await buildSiteReport(site, r);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = reportFileName(site.siteNo, new Date());
  a.click();
  URL.revokeObjectURL(url);
}
