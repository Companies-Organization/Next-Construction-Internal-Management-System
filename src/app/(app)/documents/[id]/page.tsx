import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import {
  documentFormOptions,
  getDocument,
  getDocumentHistory,
} from '@/server/services/document.service';
import { DocumentDetailView } from './DocumentDetailView';
import { DraftEditor } from './DraftEditor';

export const metadata: Metadata = { title: t.documents.title };

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageRole(['ADMIN']);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const ds = await getDataSource();
  const doc = await getDocument(ds, id);
  if (!doc) notFound();

  if (doc.status === 'DRAFT') {
    const options = await documentFormOptions(ds);
    return <DraftEditor doc={doc} options={options} />;
  }
  return <DocumentDetailView doc={doc} history={await getDocumentHistory(ds, id)} />;
}
