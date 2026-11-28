import type { Metadata } from 'next';
import { t } from '@/lib/strings/en';
import { requirePageClient } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { getPortalDashboard } from '@/server/services/portal.service';
import { PortalDashboardView } from './PortalDashboardView';

export const metadata: Metadata = { title: t.portal.title };

export default async function PortalHomePage() {
  const user = await requirePageClient();
  const data = await getPortalDashboard(await getDataSource(), user.clientId);
  return <PortalDashboardView data={data} name={user.fullName} />;
}
