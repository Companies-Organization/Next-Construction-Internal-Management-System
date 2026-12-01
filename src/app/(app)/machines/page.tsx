import type { Metadata } from 'next';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { machineFormOptions } from '@/server/services/machine.service';
import { hireFilterOptions } from '@/server/services/machine-hire.service';
import { MachinesHome } from './MachinesHome';

export const metadata: Metadata = { title: t.machines.title };

export default async function MachinesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await requirePageRole(['ADMIN']);
  const { tab } = await searchParams;
  const ds = await getDataSource();
  const [o, hires] = await Promise.all([machineFormOptions(ds), hireFilterOptions(ds)]);
  return (
    <MachinesHome
      initialTab={tab === 'rented' ? 'rented' : 'own'}
      categories={o.categories}
      sites={o.allSites}
      suppliers={hires.suppliers}
    />
  );
}
