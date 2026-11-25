import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/PageHeader';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { listKnownCities } from '@/server/services/places.service';
import { supplierTypeOptions } from '@/server/services/supplier.service';
import { SupplierForm } from '../SupplierForm';

export const metadata: Metadata = { title: t.suppliers.newTitle };

export default async function Page() {
  await requirePageRole(['ADMIN']);
  const ds = await getDataSource();
  const [types, cities] = await Promise.all([supplierTypeOptions(ds), listKnownCities(ds)]);
  return (
    <>
      <PageHeader title={t.suppliers.newTitle} subtitle={t.suppliers.newSubtitle} />
      <SupplierForm supplier={null} types={types} knownCities={cities} />
    </>
  );
}
