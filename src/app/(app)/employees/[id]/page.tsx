import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { getEmployee, getEmployeeHistory } from '@/server/services/employee.service';
import { listEmployeeAssignments, todayInfo } from '@/server/services/workforce.service';
import { EmployeeDetailView } from './EmployeeDetailView';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return { title: z.uuid().safeParse(id).success ? 'Employee' : 'Not found' };
}

export default async function EmployeePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageRole(['ADMIN']);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const ds = await getDataSource();
  const [employee, history, assignments, today] = await Promise.all([
    getEmployee(ds, id),
    getEmployeeHistory(ds, id),
    listEmployeeAssignments(ds, id),
    todayInfo(ds, [id]),
  ]);
  if (!employee) notFound();
  return (
    <EmployeeDetailView
      employee={employee}
      history={history}
      assignments={assignments}
      today={today.get(id) ?? null}
    />
  );
}
