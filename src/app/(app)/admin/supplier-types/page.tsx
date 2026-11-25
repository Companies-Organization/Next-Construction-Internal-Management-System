import type { Metadata } from 'next';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { SupplierTypeListPage } from './ListPage';

export const metadata: Metadata = { title: t.supplierTypes.title };

export default async function Page() {
  await requirePageRole(['ADMIN']);
  return <SupplierTypeListPage />;
}
