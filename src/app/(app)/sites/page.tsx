import type { Metadata } from 'next';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { siteFormOptions } from '@/server/services/site.service';
import { SitesTable } from './SitesTable';

export const metadata: Metadata = { title: t.sites.title };

export default async function SitesPage() {
  await requirePageRole(['ADMIN']);
  const o = await siteFormOptions(await getDataSource());
  return (
    <SitesTable
      clients={o.clients}
      workTypes={o.workTypes}
      contractTypes={o.contractTypes}
      supervisors={o.supervisors}
      cities={o.cities}
    />
  );
}
