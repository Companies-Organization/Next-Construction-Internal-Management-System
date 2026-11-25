import type { Metadata } from 'next';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { runningSites } from '@/server/services/workforce.service';
import { AttendancePage } from './AttendancePage';

export const metadata: Metadata = { title: t.workforce.page.title };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ siteId?: string }>;
}) {
  await requirePageRole(['ADMIN']);
  const { siteId } = await searchParams;
  const sites = await runningSites(await getDataSource());
  const initial = sites.some((s) => s.value === siteId) ? siteId! : (sites[0]?.value ?? null);
  return <AttendancePage sites={sites} initialSiteId={initial} />;
}
