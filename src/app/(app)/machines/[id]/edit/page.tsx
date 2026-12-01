import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { PageHeader } from '@/components/layout/PageHeader';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { getMachine, machineFormOptions } from '@/server/services/machine.service';
import { MachineForm } from '../../MachineForm';

export const metadata: Metadata = { title: t.nav.crumbEdit };

export default async function EditMachinePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageRole(['ADMIN']);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const ds = await getDataSource();
  const machine = await getMachine(ds, id);
  if (!machine) notFound();
  const options = await machineFormOptions(ds, machine.categoryId, machine.chargeSiteId);
  return (
    <>
      <PageHeader title={t.machines.editTitle(machine.machineNo)} subtitle={machine.name} />
      <MachineForm machine={machine} options={options} />
    </>
  );
}
