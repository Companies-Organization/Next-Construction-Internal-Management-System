import type { Metadata } from 'next';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { listEmployeeTypes, listKnownCities } from '@/server/services/employee.service';
import { EmployeesTable } from './EmployeesTable';

export const metadata: Metadata = { title: t.employees.title };

export default async function EmployeesPage() {
  await requirePageRole(['ADMIN']);
  const ds = await getDataSource();
  const [types, cities] = await Promise.all([listEmployeeTypes(ds), listKnownCities(ds)]);
  return (
    <EmployeesTable types={types.map((x) => ({ value: x.id, label: x.name }))} cities={cities} />
  );
}
