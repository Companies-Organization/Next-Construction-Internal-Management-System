'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Add from '@mui/icons-material/Add';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import MuiLink from '@mui/material/Link';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { useConfirm } from '@/components/feedback/ConfirmProvider';
import { EmptyState } from '@/components/feedback/EmptyState';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { StatusChip } from '@/components/feedback/StatusChip';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FormTextField } from '@/components/form/fields';
import { FormDialog } from '@/components/form/FormDialog';
import { FormDateField, FormMultiSelectField } from '@/components/form/more-fields';
import { PersonAvatar } from '@/components/PersonAvatar';
import { formatDate } from '@/lib/format';
import { t } from '@/lib/strings/en';
import {
  assignSchema,
  updateAssignmentSchema,
  type AssignInput,
  type UpdateAssignmentInput,
} from '@/lib/validation/attendance';
import type { AssignmentRow } from '@/server/services/workforce.service';
import {
  assignEmployeesAction,
  deleteAssignmentAction,
  updateAssignmentAction,
} from '@/app/(app)/attendance/actions';
import { TodayChip } from './TodayChip';

const W = t.workforce;
const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });

export interface AssignableEmployee {
  value: string;
  label: string;
  onSite: string | null;
}

function AssignDialog({
  siteId,
  employees,
  onClose,
  onSaved,
}: {
  siteId: string;
  employees: AssignableEmployee[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<AssignInput>({
    resolver: zodResolver(assignSchema) as unknown as Resolver<AssignInput>,
    defaultValues: {
      siteId,
      employeeIds: [],
      startDate: todayIso(),
      endDate: '',
      roleOnSite: '',
      notes: '',
    },
  });
  const options = employees.map((e) => ({
    value: e.value,
    label: e.onSite ? `${e.label} — ${W.workers.onSiteNow(e.onSite)}` : e.label,
  }));
  const onSubmit = form.handleSubmit(async () => {
    setError(null);
    const res = await assignEmployeesAction(form.getValues());
    if (!res.ok) {
      applyActionErrors(res, form.setError);
      return setError(res.error);
    }
    notify.success(W.workers.assigned(res.data));
    onSaved();
  });
  return (
    <FormDialog
      open
      title={W.workers.assignTitle}
      subtitle={W.workers.assignSubtitle}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={W.workers.assign}
      error={error}
    >
      <FormMultiSelectField
        control={form.control}
        name="employeeIds"
        label={W.workers.employees}
        required
        options={options}
        helperText={W.workers.employeesHelp}
      />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <FormDateField
          control={form.control}
          name="startDate"
          label={W.workers.startDate}
          required
        />
        <FormDateField
          control={form.control}
          name="endDate"
          label={W.workers.endDate}
          helperText={W.workers.endDateHelp}
        />
      </Box>
      <FormTextField
        control={form.control}
        name="roleOnSite"
        label={W.workers.roleOnSite}
        placeholder={W.workers.roleOnSitePh}
      />
      <FormTextField control={form.control} name="notes" label={W.workers.notes} />
    </FormDialog>
  );
}

function EditDialog({
  row,
  ending,
  onClose,
  onSaved,
}: {
  row: AssignmentRow;
  ending: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<UpdateAssignmentInput>({
    resolver: zodResolver(updateAssignmentSchema) as unknown as Resolver<UpdateAssignmentInput>,
    defaultValues: {
      id: row.id,
      startDate: row.startDate,
      endDate: ending ? (row.endDate ?? todayIso()) : (row.endDate ?? ''),
      roleOnSite: row.roleOnSite ?? '',
      notes: row.notes ?? '',
    },
  });
  const onSubmit = form.handleSubmit(async () => {
    setError(null);
    const res = await updateAssignmentAction(form.getValues());
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(W.workers.saved);
    onSaved();
  });
  return (
    <FormDialog
      open
      title={ending ? W.workers.endTitle : W.workers.editTitle}
      subtitle={
        ending
          ? `${row.employeeName} · ${W.workers.endSubtitle}`
          : `${row.employeeName} · ${row.siteNo}`
      }
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={ending ? W.workers.end : t.common.save}
      error={error}
    >
      {ending ? (
        <FormDateField
          control={form.control}
          name="endDate"
          label={W.workers.endDate2}
          required
          minDate={row.startDate}
        />
      ) : (
        <>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <FormDateField
              control={form.control}
              name="startDate"
              label={W.workers.startDate}
              required
            />
            <FormDateField
              control={form.control}
              name="endDate"
              label={W.workers.endDate}
              helperText={W.workers.endDateHelp}
            />
          </Box>
          <FormTextField
            control={form.control}
            name="roleOnSite"
            label={W.workers.roleOnSite}
            placeholder={W.workers.roleOnSitePh}
          />
          <FormTextField control={form.control} name="notes" label={W.workers.notes} />
        </>
      )}
    </FormDialog>
  );
}

const TABLE_SX = {
  '& th': { bgcolor: 'tableHead', fontWeight: 500, whiteSpace: 'nowrap' },
  '& td, & th': { py: 1.25 },
};

/** Who is assigned to a site (or, with `mode="employee"`, which sites an employee was on). */
export function AssignmentTable({
  rows,
  mode,
  onEdit,
  onEnd,
  onRemove,
}: {
  rows: AssignmentRow[];
  mode: 'site' | 'employee';
  onEdit: (r: AssignmentRow) => void;
  onEnd: (r: AssignmentRow) => void;
  onRemove: (r: AssignmentRow) => void;
}) {
  return (
    <TableContainer>
      <Table size="small" sx={TABLE_SX}>
        <TableHead>
          <TableRow>
            <TableCell>{mode === 'site' ? W.workers.employees : t.sites.fields.site}</TableCell>
            <TableCell>{W.workers.period}</TableCell>
            <TableCell>{W.today}</TableCell>
            <TableCell align="right">{W.workers.daysMarked}</TableCell>
            <TableCell />
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id} hover>
              <TableCell>
                {mode === 'site' ? (
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 1.25,
                      minWidth: 220,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <PersonAvatar name={r.employeeName} photoFileId={r.photoFileId} size={34} />
                    <Box>
                      <MuiLink
                        component={Link}
                        href={`/employees/${r.employeeId}`}
                        underline="hover"
                        sx={{ fontWeight: 500 }}
                      >
                        {r.employeeName}
                      </MuiLink>
                      <Typography variant="body2" color="text.secondary">
                        {r.employeeNo} · {r.roleOnSite ?? r.employeeType}
                      </Typography>
                    </Box>
                  </Box>
                ) : (
                  <>
                    <MuiLink
                      component={Link}
                      href={`/sites/${r.siteId}`}
                      underline="hover"
                      sx={{ fontWeight: 500 }}
                    >
                      {r.siteNo} · {r.siteName}
                    </MuiLink>
                    {r.roleOnSite ? (
                      <Typography variant="body2" color="text.secondary">
                        {r.roleOnSite}
                      </Typography>
                    ) : null}
                  </>
                )}
              </TableCell>
              <TableCell sx={{ whiteSpace: 'nowrap' }}>
                {formatDate(r.startDate)} – {r.endDate ? formatDate(r.endDate) : W.noEnd}
                {r.phase === 'upcoming' ? (
                  <Box sx={{ mt: 0.5 }}>
                    <StatusChip label={W.workers.upcoming} tone="primary" />
                  </Box>
                ) : null}
              </TableCell>
              <TableCell>
                {r.today ? <TodayChip info={r.today} showSite={mode === 'employee'} /> : '—'}
              </TableCell>
              <TableCell align="right">{r.daysMarked}</TableCell>
              <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                <Button size="small" onClick={() => onEdit(r)}>
                  {W.workers.edit}
                </Button>
                {r.phase !== 'past' && !r.endDate ? (
                  <Button size="small" onClick={() => onEnd(r)}>
                    {W.workers.end}
                  </Button>
                ) : null}
                {r.daysMarked === 0 ? (
                  <Button size="small" color="error" onClick={() => onRemove(r)}>
                    {W.workers.remove}
                  </Button>
                ) : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

/** Shared dialog/actions state for assignment tables. */
export function useAssignmentActions() {
  const router = useRouter();
  const confirm = useConfirm();
  const notify = useNotify();
  const [edit, setEdit] = useState<{ row: AssignmentRow; ending: boolean } | null>(null);
  const remove = async (r: AssignmentRow) => {
    const ok = await confirm({
      title: W.workers.removeTitle,
      heading: W.workers.removeHeading(r.employeeName),
      body: W.workers.removeBody,
      confirmLabel: W.workers.remove,
      destructive: true,
    });
    if (!ok) return;
    const res = await deleteAssignmentAction({ id: r.id });
    if (!res.ok) return notify.error(res.error);
    notify.success(W.workers.removed);
    router.refresh();
  };
  const dialog = edit ? (
    <EditDialog
      row={edit.row}
      ending={edit.ending}
      onClose={() => setEdit(null)}
      onSaved={() => {
        setEdit(null);
        router.refresh();
      }}
    />
  ) : null;
  return {
    onEdit: (row: AssignmentRow) => setEdit({ row, ending: false }),
    onEnd: (row: AssignmentRow) => setEdit({ row, ending: true }),
    onRemove: (row: AssignmentRow) => void remove(row),
    dialog,
  };
}

export function SiteWorkers({
  siteId,
  assignments,
  employees,
  canAssign,
}: {
  siteId: string;
  assignments: AssignmentRow[];
  employees: AssignableEmployee[];
  canAssign: boolean;
}) {
  const router = useRouter();
  const [assigning, setAssigning] = useState(false);
  const actions = useAssignmentActions();
  const current = assignments.filter((a) => a.phase !== 'past');
  const past = assignments.filter((a) => a.phase === 'past');

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Card>
        <Box
          sx={{
            px: 2.5,
            py: 2,
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            flexWrap: 'wrap',
            borderBottom: 1,
            borderColor: 'divider',
          }}
        >
          <Box sx={{ flex: 1 }}>
            <Typography variant="h6" component="h2">
              {W.workers.current} ({current.length})
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {W.workers.subtitle}
            </Typography>
          </Box>
          {canAssign ? (
            <Button variant="contained" startIcon={<Add />} onClick={() => setAssigning(true)}>
              {W.workers.assign}
            </Button>
          ) : null}
        </Box>
        {current.length ? (
          <AssignmentTable rows={current} mode="site" {...actions} />
        ) : (
          <EmptyState title={W.workers.empty} />
        )}
      </Card>
      <Card>
        <Box sx={{ px: 2.5, py: 1.75, borderBottom: 1, borderColor: 'divider' }}>
          <Typography variant="h6" component="h2">
            {W.workers.past} ({past.length})
          </Typography>
        </Box>
        {past.length ? (
          <AssignmentTable rows={past} mode="site" {...actions} />
        ) : (
          <EmptyState title={W.workers.noPast} />
        )}
      </Card>
      {assigning ? (
        <AssignDialog
          siteId={siteId}
          employees={employees}
          onClose={() => setAssigning(false)}
          onSaved={() => {
            setAssigning(false);
            router.refresh();
          }}
        />
      ) : null}
      {actions.dialog}
    </Box>
  );
}
