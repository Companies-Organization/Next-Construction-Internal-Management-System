import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { getClient, getClientHistory } from '@/server/services/client.service';
import { listPortalUsers } from '@/server/services/portal-user.service';
import { getClientSites } from '@/server/services/site.service';
import { ClientDetailView } from './ClientDetailView';

export const metadata: Metadata = { title: 'Client' };

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageRole(['ADMIN']);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const ds = await getDataSource();
  const [client, history, sites, portalUsers] = await Promise.all([
    getClient(ds, id),
    getClientHistory(ds, id),
    getClientSites(ds, id),
    listPortalUsers(ds, id),
  ]);
  if (!client) notFound();
  return (
    <ClientDetailView client={client} history={history} sites={sites} portalUsers={portalUsers} />
  );
}
