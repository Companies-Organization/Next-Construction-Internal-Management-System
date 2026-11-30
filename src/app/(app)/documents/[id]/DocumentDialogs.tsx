'use client';
import { ReasonDialog } from '@/components/payroll/PayDialogs';
import { t } from '@/lib/strings/en';
import { voidDocumentAction } from '../actions';

const S = t.documents;

/** Asks why an issued document is being voided. */
export function VoidDocumentDialog({
  id,
  documentRef,
  onClose,
  onSaved,
}: {
  id: string;
  documentRef: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <ReasonDialog
      id={id}
      title={S.voidTitle(documentRef)}
      subtitle={S.voidSubtitle}
      submitLabel={S.void}
      doneMessage={S.voided}
      action={voidDocumentAction}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}
