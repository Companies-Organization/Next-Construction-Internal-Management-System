import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import {
  getMachine,
  getMachineHistory,
  machineFormOptions,
} from '@/server/services/machine.service';
import { MachineDetailView } from './MachineDetailView';

export const metadata: Metadata = { title: 'Machine' };

export default async function MachinePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageRole(['ADMIN']);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const ds = await getDataSource();
  const [machine, history, options] = await Promise.all([
    getMachine(ds, id),
    getMachineHistory(ds, id),
    machineFormOptions(ds),
  ]);
  if (!machine) notFound();
  return <MachineDetailView machine={machine} options={options} history={history} />;
}
