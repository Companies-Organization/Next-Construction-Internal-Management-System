import type { Metadata } from 'next';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { listMySites } from '@/server/services/site-work.service';
import { MySitesList } from './MySitesList';

export const metadata: Metadata = { title: t.mySites.title };

/** A supervisor's home: only the sites where their linked employee is the supervisor. */
export default async function MySitesPage() {
  const user = await requirePageRole(['SITE_SUPERVISOR']);
  return <MySitesList sites={await listMySites(await getDataSource(), user.id)} />;
}
