export interface ExportColumn<T> {
  header: string;
  value: (row: T) => string | number | boolean | null | undefined;
  width?: number;
}

/** Builds an .xlsx in the browser and downloads it. exceljs is loaded only when used. */
export async function exportToExcel<T>(
  fileBase: string,
  sheet: string,
  columns: ExportColumn<T>[],
  rows: T[],
) {
  const { Workbook } = await import('exceljs');
  const wb = new Workbook();
  wb.created = new Date();
  const ws = wb.addWorksheet(sheet);
  ws.columns = columns.map((c) => ({
    header: c.header,
    width: c.width ?? Math.max(12, c.header.length + 4),
  }));
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  for (const row of rows) ws.addRow(columns.map((c) => c.value(row) ?? ''));

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const stamp = new Date().toISOString().slice(0, 10);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileBase}-${stamp}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}
