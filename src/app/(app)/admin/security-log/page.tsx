import type { Metadata } from 'next';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { auditLogFilterOptions } from '@/server/services/audit-log.service';
import { SecurityLogTable } from './SecurityLogTable';

export const metadata: Metadata = { title: t.securityLog.title };

export default async function Page() {
  await requirePageRole(['ADMIN']);
  return <SecurityLogTable options={await auditLogFilterOptions(await getDataSource())} />;
}
