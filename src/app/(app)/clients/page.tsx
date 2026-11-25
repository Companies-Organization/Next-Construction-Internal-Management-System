import type { Metadata } from 'next';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { listClientCountries } from '@/server/services/client.service';
import { listKnownCities } from '@/server/services/places.service';
import { ClientsTable } from './ClientsTable';

export const metadata: Metadata = { title: t.clients.title };

export default async function ClientsPage() {
  await requirePageRole(['ADMIN']);
  const ds = await getDataSource();
  const [countries, cities] = await Promise.all([listClientCountries(ds), listKnownCities(ds)]);
  return <ClientsTable countries={countries} cities={cities} />;
}
