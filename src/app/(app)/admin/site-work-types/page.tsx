import type { Metadata } from 'next';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { SiteWorkTypeListPage } from './ListPage';

export const metadata: Metadata = { title: t.siteWorkTypes.title };

export default async function Page() {
  await requirePageRole(['ADMIN']);
  return <SiteWorkTypeListPage />;
}
