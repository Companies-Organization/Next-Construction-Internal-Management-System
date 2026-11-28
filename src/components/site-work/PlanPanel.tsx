'use client';
import Add from '@mui/icons-material/Add';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import EditOutlined from '@mui/icons-material/EditOutlined';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useConfirm } from '@/components/feedback/ConfirmProvider';
import { EmptyState } from '@/components/feedback/EmptyState';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { formatDateTime } from '@/lib/format';
import { dayPanel, groupByWeek, weekAnchor } from '@/lib/site-plan';
import { t } from '@/lib/strings/en';
import type { PlanTaskView } from '@/server/services/site-plan.service';
import { deletePlanTaskAction } from '@/app/(app)/sites/actions';
import { setTaskDoneAction } from '@/app/(app)/site-work/actions';
import { PlanDayPanel } from './PlanDayPanel';
import { PlanWeeks } from './PlanWeeks';
import { TaskFormDialog } from './TaskFormDialog';

const P = t.sitePlan;

/**
 * A site's work plan for staff: yesterday / today / tomorrow, then week by week. Everyone who may
 * open it can mark tasks done; only the admin (`canEdit`) adds, changes and removes tasks.
 */
export function PlanPanel({
  siteId,
  siteStart,
  siteEnd,
  today,
  tasks,
  canEdit,
}: {
  siteId: string;
  siteStart: string | null;
  siteEnd: string | null;
  /** The Colombo date, from the server, so the page does not change under the reader's feet. */
  today: string;
  tasks: PlanTaskView[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const notify = useNotify();
  const confirm = useConfirm();
  const [dialog, setDialog] = useState<null | { task: PlanTaskView | null }>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const anchor = weekAnchor(siteStart, tasks);
  const weeks = useMemo(
    () => (anchor ? groupByWeek(tasks, anchor, today) : []),
    [tasks, anchor, today],
  );
  const panel = useMemo(() => dayPanel(tasks, today), [tasks, today]);

  const toggle = async (task: PlanTaskView) => {
    setBusy(task.id);
    const res = await setTaskDoneAction({ id: task.id, done: !task.done });
    setBusy(null);
    if (!res.ok) return notify.error(res.error);
    notify.success(task.done ? P.undoneOk : P.doneOk);
    router.refresh();
  };

  const remove = async (task: PlanTaskView) => {
    const ok = await confirm({
      title: P.removeTitle,
      heading: P.removeHeading(task.title),
      body: P.removeBody,
      confirmLabel: t.common.remove,
      destructive: true,
    });
    if (!ok) return;
    const res = await deletePlanTaskAction({ id: task.id });
    if (!res.ok) return notify.error(res.error);
    notify.success(P.removedOk);
    router.refresh();
  };

  const byId = new Map(tasks.map((x) => [x.id, x]));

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
            {canEdit ? P.subtitleAdmin : P.subtitleSupervisor}
          </Typography>
        </Box>
        {canEdit ? (
          <Button variant="contained" startIcon={<Add />} onClick={() => setDialog({ task: null })}>
            {P.add}
          </Button>
        ) : null}
      </Card>

      {tasks.length === 0 ? (
        <Card>
          <EmptyState title={canEdit ? P.emptyAdmin : P.emptySupervisor} />
        </Card>
      ) : (
        <>
          <PlanDayPanel panel={panel} />
          <PlanWeeks
            weeks={weeks}
            extra={(task) => {
              const full = byId.get(task.id)!;
              return (
                <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center', flexWrap: 'wrap' }}>
                  {full.done && full.doneByName ? (
                    <Typography variant="body2" color="text.secondary">
                      {P.doneBy(full.doneByName, formatDateTime(full.doneAt))}
                    </Typography>
                  ) : null}
                  <Button
                    size="small"
                    variant={full.done ? 'text' : 'outlined'}
                    disabled={busy === full.id}
                    onClick={() => void toggle(full)}
                  >
                    {full.done ? P.markUndone : P.markDone}
                  </Button>
                  {canEdit ? (
                    <>
                      <Tooltip title={t.common.edit}>
                        <IconButton
                          size="small"
                          aria-label={`${t.common.edit}: ${full.title}`}
                          onClick={() => setDialog({ task: full })}
                        >
                          <EditOutlined fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title={t.common.remove}>
                        <IconButton
                          size="small"
                          color="error"
                          aria-label={`${t.common.remove}: ${full.title}`}
                          onClick={() => void remove(full)}
                        >
                          <DeleteOutline fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </>
                  ) : null}
                </Box>
              );
            }}
          />
        </>
      )}

      {dialog ? (
        <TaskFormDialog
          siteId={siteId}
          task={dialog.task}
          siteStart={siteStart}
          siteEnd={siteEnd}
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
