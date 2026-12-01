import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { supplierHires } from '@/server/services/machine-hire.service';
import {
  getSupplier,
  getSupplierHistory,
  listDrivers,
  listSupplierPayments,
} from '@/server/services/supplier.service';
import { SupplierDetailView } from './SupplierDetailView';

export const metadata: Metadata = { title: t.suppliers.title };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePageRole(['ADMIN']);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const ds = await getDataSource();
  const [supplier, history, drivers, payments, hires] = await Promise.all([
    getSupplier(ds, id),
    getSupplierHistory(ds, id),
    listDrivers(ds, id),
    listSupplierPayments(ds, id),
    supplierHires(ds, id),
  ]);
  if (!supplier) notFound();
  return (
    <SupplierDetailView
      supplier={supplier}
      history={history}
      drivers={drivers}
      payments={payments}
      hires={hires}
    />
  );
}
