import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { getPayRun } from '@/server/services/payroll.service';
import { PayRunView } from './PayRunView';

export const metadata: Metadata = { title: t.payroll.f.payRun };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePageRole(['ADMIN']);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const run = await getPayRun(await getDataSource(), id);
  if (!run) notFound();
  return <PayRunView run={run} />;
}
