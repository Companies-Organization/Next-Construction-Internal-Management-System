'use client';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import type { DocumentDetail, DocumentFormOptions } from '@/server/services/document.service';
import { t } from '@/lib/strings/en';
import { DocumentForm } from '../DocumentForm';
import { DraftActions } from './DraftActions';

/** A draft: the form, and Download, Delete and Issue above it (Issue waits for Save). */
export function DraftEditor({
  doc,
  options,
}: {
  doc: DocumentDetail;
  options: DocumentFormOptions;
}) {
  const [dirty, setDirty] = useState(false);
  return (
    <>
      <PageHeader
        title={t.documents.editTitle(t.documents.types[doc.type])}
        subtitle={doc.ref || t.documents.draftNoNumber}
        actions={
          <DraftActions
            id={doc.id}
            title={`${t.documents.types[doc.type]} · ${doc.title}`}
            dirty={dirty}
          />
        }
      />
      <DocumentForm type={doc.type} doc={doc} options={options} onDirtyChange={setDirty} />
    </>
  );
}
