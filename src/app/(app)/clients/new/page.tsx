import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/PageHeader';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { listKnownCities } from '@/server/services/places.service';
import { ClientForm } from '../ClientForm';

export const metadata: Metadata = { title: t.clients.newTitle };

export default async function NewClientPage() {
  await requirePageRole(['ADMIN']);
  const cities = await listKnownCities(await getDataSource());
  return (
    <>
      <PageHeader title={t.clients.newTitle} subtitle={t.clients.newSubtitle} />
      <ClientForm client={null} knownCities={cities} />
    </>
  );
}
