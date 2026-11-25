import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { PageHeader } from '@/components/layout/PageHeader';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { getClient } from '@/server/services/client.service';
import { listKnownCities } from '@/server/services/places.service';
import { ClientForm } from '../../ClientForm';

export const metadata: Metadata = { title: t.nav.crumbEdit };

export default async function EditClientPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageRole(['ADMIN']);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const ds = await getDataSource();
  const [client, cities] = await Promise.all([getClient(ds, id), listKnownCities(ds)]);
  if (!client) notFound();
  return (
    <>
      <PageHeader title={t.clients.editTitle(client.clientNo)} subtitle={client.displayName} />
      <ClientForm client={client} knownCities={cities} />
    </>
  );
}
