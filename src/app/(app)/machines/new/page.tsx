import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/PageHeader';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { machineFormOptions } from '@/server/services/machine.service';
import { MachineForm } from '../MachineForm';

export const metadata: Metadata = { title: t.machines.newTitle };

export default async function NewMachinePage() {
  await requirePageRole(['ADMIN']);
  const options = await machineFormOptions(await getDataSource());
  return (
    <>
      <PageHeader title={t.machines.newTitle} subtitle={t.machines.newSubtitle} />
      <MachineForm machine={null} options={options} />
    </>
  );
}
