import { formatDate } from '@/lib/format';
import { t } from '@/lib/strings/en';
import type { SiteReport } from '@/server/services/site-costs.service';

const C = t.siteCosts;
const R = C.reportCols;
const n = (v: string) => Number(v);

/** Builds the site report workbook in the browser and downloads it. exceljs loads on demand. */
export async function downloadSiteReport(
  site: { siteNo: string; name: string; clientName: string },
  r: SiteReport,
) {
  const { Workbook } = await import('exceljs');
  const wb = new Workbook();
  wb.created = new Date();

  const sheet = (name: string, cols: { header: string; width: number }[], rows: unknown[][]) => {
    const ws = wb.addWorksheet(name);
    ws.columns = cols.map((c) => ({ header: c.header, width: c.width }));
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    for (const row of rows) ws.addRow(row);
    // Amount columns: thousands separators, 2 decimals.
    ws.columns.forEach((col) => {
      if (col.header === R.amount || col.header === t.deliveries.f.total) col.numFmt = '#,##0.00';
    });
    return ws;
  };

  const c = r.costs;
  const summary = sheet(
    C.sheets.summary,
    [
      { header: R.item, width: 36 },
      { header: R.amount, width: 18 },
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
      [C.total, n(c.total)],
      [],
      [C.budget, c.budget ? n(c.budget) : null],
      [C.budgetUsed(c.budgetUsedPercent ?? 0), null],
      [Number(c.profit) < 0 ? C.loss : C.profit, n(c.profit)],
      [C.cash, n(c.cash)],
    ],
  );
  summary.getRow(13).font = { bold: true };

  sheet(
    C.sheets.labour,
    [
      { header: R.payRun, width: 14 },
      { header: R.period, width: 26 },
      { header: R.employee, width: 26 },
      { header: R.days, width: 10 },
      { header: R.otHours, width: 10 },
      { header: R.amount, width: 16 },
    ],
    [
      ...r.labourRuns.map((l) => [
        l.payRunNo,
        `${formatDate(l.periodFrom)} – ${formatDate(l.periodTo)}`,
        `${l.workers} ${R.workers.toLowerCase()}`,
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
      { header: t.deliveries.f.transport, width: 14 },
      { header: t.deliveries.f.total, width: 16 },
      { header: t.deliveries.f.balance, width: 16 },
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
      { header: R.amount, width: 16 },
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
      { header: R.amount, width: 14 },
    ],
    r.repairs.map((x) => [
      formatDate(x.date),
      `${x.machineNo} ${x.machineName}`,
      x.description,
      x.vendor,
      n(x.cost),
    ]),
  );

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${site.siteNo}-report-${new Date().toISOString().slice(0, 10)}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}
