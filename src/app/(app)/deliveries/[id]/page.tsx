import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { getDelivery, getSupplier } from '@/server/services/supplier.service';
import { DeliveryView } from './DeliveryView';

export const metadata: Metadata = { title: t.deliveries.f.deliveryNo };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePageRole(['ADMIN']);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const ds = await getDataSource();
  const delivery = await getDelivery(ds, id);
  if (!delivery) notFound();
  const supplier = await getSupplier(ds, delivery.supplierId);
  return <DeliveryView delivery={delivery} supplierOwed={supplier?.owed ?? '0.00'} />;
}
