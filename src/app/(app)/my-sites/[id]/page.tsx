import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { colomboToday } from '@/lib/site-plan';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { listPlanTasks } from '@/server/services/site-plan.service';
import { listProgress } from '@/server/services/site-progress.service';
import { getMySite } from '@/server/services/site-work.service';
import { MySiteView } from './MySiteView';

export const metadata: Metadata = { title: t.mySites.title };

export default async function MySitePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageRole(['SITE_SUPERVISOR']);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const ds = await getDataSource();
  // Not theirs (or not a site): "not found", never a hint that it exists.
  const site = await getMySite(ds, user.id, id);
  if (!site) notFound();
  const [tasks, progress] = await Promise.all([listPlanTasks(ds, id), listProgress(ds, id)]);
  return <MySiteView site={site} tasks={tasks} progress={progress} today={colomboToday()} />;
}
