import type { Metadata } from 'next';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { suggestedPayRunStart } from '@/server/services/payroll.service';
import { NewPayRun } from './NewPayRun';

export const metadata: Metadata = { title: t.payroll.newRun };

export default async function Page() {
  await requirePageRole(['ADMIN']);
  return <NewPayRun suggestedFrom={await suggestedPayRunStart(await getDataSource())} />;
}
