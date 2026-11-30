import type { Metadata } from 'next';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { documentFormOptions } from '@/server/services/document.service';
import { DocumentsTable } from './DocumentsTable';

export const metadata: Metadata = { title: t.documents.title };

export default async function DocumentsPage() {
  await requirePageRole(['ADMIN']);
  const { clients } = await documentFormOptions(await getDataSource());
  return <DocumentsTable clients={clients.map(({ value, label }) => ({ value, label }))} />;
}
