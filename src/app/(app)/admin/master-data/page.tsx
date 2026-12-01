import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/PageHeader';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { listCounts } from '@/server/services/lists.service';
import { ListsGrid } from './ListsGrid';

export const metadata: Metadata = { title: t.lists.title };

/** Master data: one place for the seven lookup lists, instead of seven menu items (owner, 2026-11-29). */
export default async function ListsPage() {
  await requirePageRole(['ADMIN']);
  const counts = await listCounts(await getDataSource());
  return (
    <>
      <PageHeader title={t.lists.title} subtitle={t.lists.subtitle} />
      <ListsGrid counts={counts} />
    </>
  );
}
