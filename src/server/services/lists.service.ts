import 'server-only';
import type { DataSource } from 'typeorm';
import type { ListIcon } from '@/lib/nav';

/** Table of each lookup list shown on the Lists page. */
const TABLES: Record<ListIcon, string> = {
  employeeTypes: 'employee_types',
  siteWorkTypes: 'site_work_types',
  machineCategories: 'machine_categories',
  supplierTypes: 'supplier_types',
  materials: 'materials',
  contractTypes: 'contract_types',
  expenseTypes: 'expense_types',
};

export type ListCounts = Record<ListIcon, { total: number; inUse: number }>;

/** How many items each list has, and how many can still be chosen (not archived). One query. */
export async function listCounts(ds: DataSource): Promise<ListCounts> {
  const parts = Object.entries(TABLES).map(
    ([key, table]) =>
      `SELECT '${key}' AS key, count(*)::int AS total, count(*) FILTER (WHERE "isActive")::int AS "inUse"
         FROM ${table} WHERE "deletedAt" IS NULL`,
  );
  const rows = (await ds.query(parts.join(' UNION ALL '))) as {
    key: ListIcon;
    total: number;
    inUse: number;
  }[];
  return Object.fromEntries(
    rows.map((r) => [r.key, { total: r.total, inUse: r.inUse }]),
  ) as ListCounts;
}
