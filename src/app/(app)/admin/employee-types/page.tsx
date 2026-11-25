import type { Metadata } from 'next';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { EmployeeTypeListPage } from './ListPage';

export const metadata: Metadata = { title: t.employeeTypes.title };

export default async function Page() {
  await requirePageRole(['ADMIN']);
  return <EmployeeTypeListPage />;
}
