import type { Metadata } from 'next';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { deliveryFilterOptions } from '@/server/services/supplier.service';
import { DeliveriesPage } from './DeliveriesPage';

export const metadata: Metadata = { title: t.deliveries.title };

export default async function Page() {
  await requirePageRole(['ADMIN']);
  const o = await deliveryFilterOptions(await getDataSource());
  return <DeliveriesPage suppliers={o.suppliers} sites={o.sites} />;
}
