import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { getDaySheet, getHire, getHireHistory } from '@/server/services/machine-hire.service';
import { getSupplier } from '@/server/services/supplier.service';
import { MachineHireView } from './MachineHireView';

export const metadata: Metadata = { title: t.machineHires.title };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageRole(['ADMIN']);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const ds = await getDataSource();
  const hire = await getHire(ds, id);
  if (!hire) notFound();
  const actor = { id: user.id, fullName: user.fullName, role: user.role };
  const [history, sheet, supplier] = await Promise.all([
    getHireHistory(ds, id),
    getDaySheet(ds, actor, id),
    getSupplier(ds, hire.supplierId),
  ]);
  return (
    <MachineHireView
      hire={hire}
      history={history}
      sheet={sheet}
      supplierOwed={supplier?.owed ?? '0.00'}
    />
  );
}
