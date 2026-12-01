import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { PageHeader } from '@/components/layout/PageHeader';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { countMachinesAtSite } from '@/server/services/machine.service';
import { countOpenHiresAtSite } from '@/server/services/machine-hire.service';
import { getSite, siteFormOptions } from '@/server/services/site.service';
import { SiteForm } from '../../SiteForm';

export const metadata: Metadata = { title: t.nav.crumbEdit };

export default async function EditSitePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageRole(['ADMIN']);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const ds = await getDataSource();
  const site = await getSite(ds, id);
  if (!site) notFound();
  const [options, machinesOnSite, openHires] = await Promise.all([
    siteFormOptions(ds, site),
    countMachinesAtSite(ds, site.id),
    countOpenHiresAtSite(ds, site.id),
  ]);
  return (
    <>
      <PageHeader title={t.sites.editTitle(site.siteNo)} subtitle={site.name} />
      <SiteForm
        site={site}
        options={options}
        machinesOnSite={machinesOnSite}
        openHires={openHires}
      />
    </>
  );
}
