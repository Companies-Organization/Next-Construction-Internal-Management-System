'use client';
import Add from '@mui/icons-material/Add';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import EditOutlined from '@mui/icons-material/EditOutlined';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useConfirm } from '@/components/feedback/ConfirmProvider';
import { EmptyState } from '@/components/feedback/EmptyState';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { formatDate, formatDateTime } from '@/lib/format';
import { t } from '@/lib/strings/en';
import type { ProgressView } from '@/server/services/site-progress.service';
import { deleteProgressAction } from '@/app/(app)/sites/actions';
import { ProgressFeed } from './ProgressFeed';
import { ProgressFormDialog } from './ProgressFormDialog';

const P = t.siteProgress;

/**
 * A site's daily progress for staff. The admin and the site's supervisor add and change days;
 * only the admin (`canDelete`) removes one.
 */
export function ProgressPanel({
  siteId,
  today,
  records,
  canDelete,
}: {
  siteId: string;
  /** The Colombo date, from the server. */
  today: string;
  records: ProgressView[];
  canDelete: boolean;
}) {
  const router = useRouter();
  const notify = useNotify();
  const confirm = useConfirm();
  const [dialog, setDialog] = useState<null | { record: ProgressView | null }>(null);

  const remove = async (r: ProgressView) => {
    const ok = await confirm({
      title: P.removeTitle,
      heading: P.removeHeading(formatDate(r.workDate)),
      body: P.removeBody,
      confirmLabel: t.common.remove,
      destructive: true,
    });
    if (!ok) return;
    const res = await deleteProgressAction({ id: r.id });
    if (!res.ok) return notify.error(res.error);
    notify.success(P.removedOk);
    router.refresh();
  };

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Card
        sx={{ px: 2.5, py: 2, display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}
      >
        <Box sx={{ flex: 1, minWidth: 220 }}>
          <Typography variant="h6" component="h2">
            {P.title}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {canDelete ? P.subtitle : P.subtitleSupervisor}
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<Add />} onClick={() => setDialog({ record: null })}>
          {P.add}
        </Button>
      </Card>

      {records.length === 0 ? (
        <Card>
          <EmptyState title={P.empty} />
        </Card>
      ) : (
        <ProgressFeed
          records={records}
          extra={(r) => (
            <Box
              sx={{
                mt: 1.5,
                display: 'flex',
                gap: 1,
                alignItems: 'center',
                flexWrap: 'wrap',
              }}
            >
              <Typography variant="body2" color="text.secondary" sx={{ flex: 1, minWidth: 200 }}>
                {P.recordedBy(r.savedByName, formatDateTime(r.savedAt))}
              </Typography>
              <Button
                size="small"
                startIcon={<EditOutlined />}
                onClick={() => setDialog({ record: r })}
              >
                {t.common.edit}
              </Button>
              {canDelete ? (
                <Button
                  size="small"
                  color="error"
                  startIcon={<DeleteOutline />}
                  onClick={() => void remove(r)}
                >
                  {t.common.remove}
                </Button>
              ) : null}
            </Box>
          )}
        />
      )}

      {dialog ? (
        <ProgressFormDialog
          siteId={siteId}
          record={dialog.record}
          today={today}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            router.refresh();
          }}
        />
      ) : null}
    </Box>
  );
}
