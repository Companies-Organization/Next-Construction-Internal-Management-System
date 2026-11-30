'use client';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import SendOutlined from '@mui/icons-material/SendOutlined';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ViewPdfButton } from '@/components/documents/PdfViewer';
import { useConfirm } from '@/components/feedback/ConfirmProvider';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { t } from '@/lib/strings/en';
import { deleteDocumentAction, issueDocumentAction } from '../actions';

const S = t.documents;

const fieldName = (f: string): string =>
  f.startsWith('lines') ? S.sections.lines : ((S.f as Record<string, string>)[f] ?? f);

/** The refusal text with the fields it is about, e.g. "Valid until: Cannot be before the issue date." */
function issueMessage(error: string, fieldErrors?: Record<string, string[]>): string {
  const detail = Object.entries(fieldErrors ?? {}).map(
    ([f, m]) => `${fieldName(f)}: ${m.join(' ')}`,
  );
  return detail.length ? `${error} ${detail.join(' ')}` : error;
}

/** View PDF, delete and issue for a draft. All three use the saved draft. */
export function DraftActions({ id, title, dirty }: { id: string; title: string; dirty: boolean }) {
  const router = useRouter();
  const confirm = useConfirm();
  const notify = useNotify();
  const [busy, setBusy] = useState(false);

  const issue = async () => {
    const ok = await confirm({ title: S.issueTitle, body: S.issueBody, confirmLabel: S.issue });
    if (!ok) return;
    setBusy(true);
    const res = await issueDocumentAction({ id });
    setBusy(false);
    if (!res.ok) return notify.error(issueMessage(res.error, res.fieldErrors));
    notify.success(S.issued(res.data.ref));
    router.refresh();
  };

  const remove = async () => {
    const ok = await confirm({
      title: S.deleteTitle,
      body: S.deleteBody,
      confirmLabel: t.common.delete,
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    const res = await deleteDocumentAction({ id });
    setBusy(false);
    if (!res.ok) return notify.error(res.error);
    notify.success(S.deleted);
    router.push('/documents');
    router.refresh();
  };

  return (
    <>
      <ViewPdfButton id={id} title={title} />
      <Button
        variant="outlined"
        color="error"
        startIcon={<DeleteOutline />}
        disabled={busy}
        onClick={() => void remove()}
      >
        {S.delete}
      </Button>
      <Tooltip title={dirty ? S.issueSaveFirst : ''}>
        <span>
          <Button
            variant="contained"
            startIcon={<SendOutlined />}
            loading={busy}
            disabled={dirty}
            onClick={() => void issue()}
          >
            {S.issue}
          </Button>
        </span>
      </Tooltip>
    </>
  );
}
