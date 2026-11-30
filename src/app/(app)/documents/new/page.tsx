import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/PageHeader';
import { OFFERED_DOCUMENT_TYPES, type DocumentType } from '@/lib/documents';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { documentFormOptions } from '@/server/services/document.service';
import { DocumentForm } from '../DocumentForm';

export const metadata: Metadata = { title: t.documents.add };

const typeOf = (raw: string | string[] | undefined): DocumentType => {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return OFFERED_DOCUMENT_TYPES.find((x) => x === v) ?? 'QUOTATION';
};

export default async function NewDocumentPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string | string[] }>;
}) {
  await requirePageRole(['ADMIN']);
  const type = typeOf((await searchParams).type);
  const options = await documentFormOptions(await getDataSource());
  return (
    <>
      <PageHeader
        title={t.documents.newTitle(t.documents.types[type])}
        subtitle={t.documents.newSubtitle}
      />
      <DocumentForm type={type} doc={null} options={options} />
    </>
  );
}
