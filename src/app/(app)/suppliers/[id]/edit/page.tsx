import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { PageHeader } from '@/components/layout/PageHeader';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { listKnownCities } from '@/server/services/places.service';
import { getSupplier, supplierTypeOptions } from '@/server/services/supplier.service';
import { SupplierForm } from '../../SupplierForm';

export const metadata: Metadata = { title: t.nav.crumbEdit };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePageRole(['ADMIN']);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const ds = await getDataSource();
  const supplier = await getSupplier(ds, id);
  if (!supplier) notFound();
  const [types, cities] = await Promise.all([
    supplierTypeOptions(ds, supplier.typeId),
    listKnownCities(ds),
  ]);
  return (
    <>
      <PageHeader title={t.suppliers.editTitle(supplier.supplierNo)} subtitle={supplier.name} />
      <SupplierForm supplier={supplier} types={types} knownCities={cities} />
    </>
  );
}
