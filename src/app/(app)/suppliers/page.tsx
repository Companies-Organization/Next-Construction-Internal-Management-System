import type { Metadata } from 'next';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { supplierCities, supplierTypeOptions } from '@/server/services/supplier.service';
import { SuppliersTable } from './SuppliersTable';

export const metadata: Metadata = { title: t.suppliers.title };

export default async function Page() {
  await requirePageRole(['ADMIN']);
  const ds = await getDataSource();
  const [types, cities] = await Promise.all([supplierTypeOptions(ds), supplierCities(ds)]);
  return <SuppliersTable types={types} cities={cities} />;
}
