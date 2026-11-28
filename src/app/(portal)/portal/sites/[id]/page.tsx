import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { t } from '@/lib/strings/en';
import { requirePageClient } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { getPortalSite } from '@/server/services/portal.service';
import { PortalSiteView } from './PortalSiteView';

export const metadata: Metadata = { title: t.portal.title };

export default async function PortalSitePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageClient();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  // Scoped by the signed-in client in SQL: a site of anyone else is simply not found.
  const site = await getPortalSite(await getDataSource(), user.clientId, id);
  if (!site) notFound();
  return <PortalSiteView site={site} />;
}
