import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/PageHeader';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { listEmployeeTypes, listKnownCities } from '@/server/services/employee.service';
import { EmployeeForm } from '../EmployeeForm';

export const metadata: Metadata = { title: t.employees.newTitle };

export default async function NewEmployeePage() {
  await requirePageRole(['ADMIN']);
  const ds = await getDataSource();
  const [types, cities] = await Promise.all([
    listEmployeeTypes(ds, { activeOnly: true }),
    listKnownCities(ds),
  ]);
  return (
    <>
      <PageHeader title={t.employees.newTitle} subtitle={t.employees.newSubtitle} />
      <EmployeeForm
        employee={null}
        typeOptions={types.map((x) => ({ value: x.id, label: x.name }))}
        knownCities={cities}
      />
    </>
  );
}
