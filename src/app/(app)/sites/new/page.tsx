import type { Metadata } from 'next';
import { z } from 'zod';
import { PageHeader } from '@/components/layout/PageHeader';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { siteFormOptions } from '@/server/services/site.service';
import { SiteForm } from '../SiteForm';

export const metadata: Metadata = { title: t.sites.newTitle };

export default async function NewSitePage({
  searchParams,
}: {
  searchParams: Promise<{ clientId?: string }>;
}) {
  await requirePageRole(['ADMIN']);
  const { clientId } = await searchParams;
  const options = await siteFormOptions(await getDataSource());
  const preset =
    clientId &&
    z.uuid().safeParse(clientId).success &&
    options.clients.some((c) => c.value === clientId)
      ? clientId
      : undefined;
  return (
    <>
      <PageHeader title={t.sites.newTitle} subtitle={t.sites.newSubtitle} />
      <SiteForm site={null} options={options} presetClientId={preset} />
    </>
  );
}
