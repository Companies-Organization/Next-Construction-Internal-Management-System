import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { PageHeader } from '@/components/layout/PageHeader';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import {
  getEmployee,
  listEmployeeTypes,
  listKnownCities,
} from '@/server/services/employee.service';
import { EmployeeForm } from '../../EmployeeForm';

export const metadata: Metadata = { title: t.nav.crumbEdit };

export default async function EditEmployeePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageRole(['ADMIN']);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const ds = await getDataSource();
  const [employee, types, cities] = await Promise.all([
    getEmployee(ds, id),
    listEmployeeTypes(ds),
    listKnownCities(ds),
  ]);
  if (!employee) notFound();
  // Active types, plus archived ones this employee already has.
  const keep = new Set([employee.primaryTypeId, ...employee.skills.map((s) => s.id)]);
  const typeOptions = types
    .filter((x) => x.isActive || keep.has(x.id))
    .map((x) => ({ value: x.id, label: x.name }));
  return (
    <>
      <PageHeader
        title={t.employees.editTitle(employee.employeeNo)}
        subtitle={`${employee.firstName} ${employee.lastName}`}
      />
      <EmployeeForm employee={employee} typeOptions={typeOptions} knownCities={cities} />
    </>
  );
}
