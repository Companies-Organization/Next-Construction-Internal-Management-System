'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Add from '@mui/icons-material/Add';
import ArchiveOutlined from '@mui/icons-material/ArchiveOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import EditOutlined from '@mui/icons-material/EditOutlined';
import UnarchiveOutlined from '@mui/icons-material/UnarchiveOutlined';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import type { MRT_ColumnDef } from 'material-react-table';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { DataTable, type FilterDef, type RowAction } from '@/components/data-table/DataTable';
import { useConfirm } from '@/components/feedback/ConfirmProvider';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { StatusChip } from '@/components/feedback/StatusChip';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FormSelectField, FormTextField } from '@/components/form/fields';
import { FormDialog } from '@/components/form/FormDialog';
import { FormSwitchField } from '@/components/form/more-fields';
import { PageHeader } from '@/components/layout/PageHeader';
import type { ActionResult } from '@/lib/action-result';
import { t } from '@/lib/strings/en';
import type { ListQuery, ListResult } from '@/lib/validation/list-query';
import {
  updateLookupSchema,
  type LookupInput,
  type UpdateLookupInput,
} from '@/lib/validation/lookup';
import type { LookupRow } from '@/server/services/lookup.service';

const L = t.lookups;
const NEW_ID = '00000000-0000-4000-8000-000000000000';

export interface LookupStrings {
  title: string;
  subtitle: string;
  add: string;
  createTitle: string;
  editTitle: string;
  namePh: string;
  /** Column header for the usage count, e.g. "Employees". */
  usedBy: string;
}

export interface LookupActions {
  list: (q: ListQuery) => Promise<ActionResult<ListResult<LookupRow>>>;
  create: (input: LookupInput) => Promise<ActionResult<undefined>>;
  update: (input: UpdateLookupInput) => Promise<ActionResult<undefined>>;
  remove: (input: { id: string }) => Promise<ActionResult<undefined>>;
}

/** Optional yes/no setting shown as a switch in the dialog and a column in the table. */
export interface LookupFlag {
  label: string;
  help: string;
  yes: string;
  no: string;
}

/** Optional pick-one setting shown as a select in the dialog and a column in the table. */
export interface LookupChoice {
  label: string;
  help?: string;
  options: { value: string; label: string }[];
}

const FILTERS: FilterDef[] = [
  {
    id: 'isActive',
    label: L.status,
    options: [
      { value: 'true', label: L.active },
      { value: 'false', label: L.archived },
    ],
  },
];

function LookupDialog({
  row,
  strings,
  flag,
  choice,
  actions,
  onClose,
  onSaved,
}: {
  row: LookupRow | null;
  strings: LookupStrings;
  flag?: LookupFlag;
  choice?: LookupChoice;
  actions: LookupActions;
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<UpdateLookupInput>({
    resolver: zodResolver(updateLookupSchema),
    defaultValues: {
      id: row?.id ?? NEW_ID,
      name: row?.name ?? '',
      description: row?.description ?? '',
      isActive: row?.isActive ?? true,
      flag: row?.flag ?? false,
      choice: row?.choice ?? '',
    },
  });
  const onSubmit = form.handleSubmit(async ({ id, isActive, ...rest }) => {
    setError(null);
    const res = row ? await actions.update({ id, isActive, ...rest }) : await actions.create(rest);
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(L.saved);
    onSaved();
  });
  return (
    <FormDialog
      open
      title={row ? strings.editTitle : strings.createTitle}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitDisabled={!!row && !form.formState.isDirty}
      submitLabel={row ? t.common.save : t.common.create}
      error={error}
    >
      <FormTextField
        control={form.control}
        name="name"
        label={L.name}
        required
        placeholder={strings.namePh}
        autoFocus
      />
      <FormTextField
        control={form.control}
        name="description"
        label={L.description}
        multiline
        minRows={2}
      />
      {flag ? (
        <FormSwitchField
          control={form.control}
          name="flag"
          label={flag.label}
          helperText={flag.help}
        />
      ) : null}
      {choice ? (
        <FormSelectField
          control={form.control}
          name="choice"
          label={choice.label}
          helperText={choice.help}
          required
          options={choice.options}
        />
      ) : null}
    </FormDialog>
  );
}

/** Admin page for one editable list: add, rename, archive/restore, delete when unused. */
export function LookupTable({
  strings,
  actions,
  flag,
  choice,
}: {
  strings: LookupStrings;
  actions: LookupActions;
  flag?: LookupFlag;
  choice?: LookupChoice;
}) {
  const confirm = useConfirm();
  const notify = useNotify();
  const [reloadKey, setReloadKey] = useState(0);
  const [dialog, setDialog] = useState<{ row: LookupRow | null } | null>(null);
  const reload = () => setReloadKey((k) => k + 1);

  const columns = useMemo<MRT_ColumnDef<LookupRow>[]>(
    () => [
      {
        accessorKey: 'name',
        header: L.name,
        Cell: ({ row: { original: r } }) => (
          <>
            <Typography variant="body1" sx={{ fontWeight: 500 }}>
              {r.name}
            </Typography>
            {r.description ? (
              <Typography variant="body2" color="text.secondary">
                {r.description}
              </Typography>
            ) : null}
          </>
        ),
      },
      ...(flag
        ? [
            {
              accessorKey: 'flag',
              header: flag.label,
              enableSorting: false,
              Cell: ({ row }: { row: { original: LookupRow } }) =>
                row.original.flag ? (
                  <StatusChip label={flag.yes} tone="primary" />
                ) : (
                  <StatusChip label={flag.no} tone="neutral" />
                ),
            } satisfies MRT_ColumnDef<LookupRow>,
          ]
        : []),
      ...(choice
        ? [
            {
              accessorKey: 'choice',
              header: choice.label,
              enableSorting: false,
              Cell: ({ row }: { row: { original: LookupRow } }) =>
                choice.options.find((o) => o.value === row.original.choice)?.label ?? '—',
            } satisfies MRT_ColumnDef<LookupRow>,
          ]
        : []),
      { accessorKey: 'useCount', header: strings.usedBy },
      {
        accessorKey: 'isActive',
        header: L.status,
        enableSorting: false,
        Cell: ({ row }) =>
          row.original.isActive ? (
            <StatusChip label={L.active} tone="success" />
          ) : (
            <StatusChip label={L.archived} tone="neutral" />
          ),
      },
    ],
    [flag, choice, strings.usedBy],
  );

  const setActive = async (r: LookupRow, isActive: boolean) => {
    const res = await actions.update({
      id: r.id,
      name: r.name,
      description: r.description,
      isActive,
      flag: r.flag,
      choice: r.choice,
    });
    if (!res.ok) return notify.error(res.error);
    notify.success(L.saved);
    reload();
  };

  const remove = async (r: LookupRow) => {
    const ok = await confirm({
      title: L.deleteTitle,
      heading: L.deleteHeading(r.name),
      body: L.deleteBody,
      confirmLabel: t.common.delete,
      destructive: true,
    });
    if (!ok) return;
    const res = await actions.remove({ id: r.id });
    if (!res.ok) return notify.error(res.error);
    notify.success(L.deleted);
    reload();
  };

  const rowActions = (r: LookupRow): RowAction[] => [
    { label: t.common.edit, icon: <EditOutlined />, onClick: () => setDialog({ row: r }) },
    r.isActive
      ? {
          label: t.common.archive,
          icon: <ArchiveOutlined />,
          onClick: () => void setActive(r, false),
        }
      : {
          label: t.common.restore,
          icon: <UnarchiveOutlined />,
          onClick: () => void setActive(r, true),
        },
    ...(r.useCount === 0
      ? [
          {
            label: t.common.delete,
            icon: <DeleteOutline />,
            onClick: () => void remove(r),
            danger: true,
          },
        ]
      : []),
  ];

  return (
    <>
      <PageHeader
        title={strings.title}
        subtitle={`${strings.subtitle} ${L.archivedHelp}`}
        actions={
          <Button variant="contained" startIcon={<Add />} onClick={() => setDialog({ row: null })}>
            {strings.add}
          </Button>
        }
      />
      <DataTable<LookupRow>
        mobileRow={(r) => ({
          name: r.name,
          title: r.name,
          lines: [
            r.description,
            choice?.options.find((o) => o.value === r.choice)?.label,
            `${strings.usedBy}: ${r.useCount}`,
          ],
          status: (
            <>
              {flag ? (
                <StatusChip
                  label={r.flag ? flag.yes : flag.no}
                  tone={r.flag ? 'primary' : 'neutral'}
                />
              ) : null}
              <StatusChip
                label={r.isActive ? L.active : L.archived}
                tone={r.isActive ? 'success' : 'neutral'}
              />
            </>
          ),
        })}
        columns={columns}
        fetchPage={actions.list}
        getRowId={(r) => r.id}
        reloadKey={reloadKey}
        filters={FILTERS}
        rowActions={rowActions}
        initialPageSize={25}
      />
      {dialog ? (
        <LookupDialog
          row={dialog.row}
          strings={strings}
          flag={flag}
          choice={choice}
          actions={actions}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            reload();
          }}
        />
      ) : null}
    </>
  );
}
