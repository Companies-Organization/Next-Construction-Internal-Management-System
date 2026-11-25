import type { Metadata } from 'next';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { machineFormOptions } from '@/server/services/machine.service';
import { MachinesTable } from './MachinesTable';

export const metadata: Metadata = { title: t.machines.title };

export default async function MachinesPage() {
  await requirePageRole(['ADMIN']);
  const o = await machineFormOptions(await getDataSource());
  return <MachinesTable categories={o.categories} sites={o.allSites} />;
}
