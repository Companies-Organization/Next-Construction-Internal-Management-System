'use client';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { MRT_ColumnDef } from 'material-react-table';
import { useMemo } from 'react';
import { DataTable, type FilterDef } from '@/components/data-table/DataTable';
import type { ExportColumn } from '@/components/data-table/export-excel';
import { StatusChip, type StatusTone } from '@/components/feedback/StatusChip';
import { PageHeader } from '@/components/layout/PageHeader';
import { formatDateTime } from '@/lib/format';
import { t } from '@/lib/strings/en';
import type { AuditLogRow } from '@/server/services/audit-log.service';
import { listAuditLogAction } from './actions';

const L = t.securityLog;
const label = (action: string) =>
  (action.charAt(0) + action.slice(1).toLowerCase().replace(/_/g, ' ')).replace(
    /\bcsrf\b/i,
    'CSRF',
  );

/** Red for attacks and lockouts, amber for failures, blue for sign-in events, grey for edits. */
function tone(r: AuditLogRow): StatusTone {
  if (['TOKEN_REUSE_DETECTED', 'CSRF_REJECTED', 'ACCOUNT_LOCKED'].includes(r.action))
    return 'error';
  if (['LOGIN_FAILED', 'RATE_LIMITED', 'ACCESS_DENIED', 'DISABLE'].includes(r.action))
    return 'warning';
  if (r.security) return 'primary';
  if (r.action === 'DELETE' || r.action === 'VOID' || r.action === 'CANCEL') return 'warning';
  return 'neutral';
}

const exportColumns: ExportColumn<AuditLogRow>[] = [
  { header: L.at, value: (r) => formatDateTime(r.at), width: 18 },
  { header: L.user, value: (r) => r.userName ?? L.system, width: 22 },
  { header: L.action, value: (r) => r.action, width: 22 },
  {
    header: L.record,
    value: (r) => `${r.entityType}${r.entityId ? ` ${r.entityId}` : ''}`,
    width: 40,
  },
  { header: L.ip, value: (r) => r.ip, width: 16 },
  { header: L.details, value: (r) => r.details, width: 80 },
];

export function SecurityLogTable({
  options,
}: {
  options: { actions: string[]; entityTypes: string[]; users: { value: string; label: string }[] };
}) {
  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'kind',
        label: L.kind,
        options: [
          { value: 'security', label: L.kinds.security },
          { value: 'data', label: L.kinds.data },
        ],
      },
      { id: 'date', label: L.date, kind: 'dateRange' },
      {
        id: 'action',
        label: L.action,
        options: options.actions.map((a) => ({ value: a, label: label(a) })),
      },
      { id: 'userId', label: L.user, options: options.users },
      {
        id: 'entityType',
        label: L.recordType,
        options: options.entityTypes.map((x) => ({ value: x, label: x })),
      },
    ],
    [options],
  );
  const columns = useMemo<MRT_ColumnDef<AuditLogRow>[]>(
    () => [
      {
        accessorKey: 'at',
        header: L.at,
        Cell: ({ row }) => (
          <Box component="span" sx={{ whiteSpace: 'nowrap' }}>
            {formatDateTime(row.original.at)}
          </Box>
        ),
      },
      {
        accessorKey: 'userName',
        header: L.user,
        Cell: ({ row: { original: r } }) => (
          <Box>
            <Typography>{r.userName || L.system}</Typography>
            {r.ip ? (
              <Typography variant="body2" color="text.secondary">
                {r.ip}
              </Typography>
            ) : null}
          </Box>
        ),
      },
      {
        accessorKey: 'action',
        header: L.action,
        Cell: ({ row: { original: r } }) => <StatusChip label={label(r.action)} tone={tone(r)} />,
      },
      {
        accessorKey: 'entityType',
        header: L.record,
        enableSorting: false,
        Cell: ({ row: { original: r } }) => (
          <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }}>
            {r.entityType}
          </Typography>
        ),
      },
      {
        accessorKey: 'details',
        header: L.details,
        enableSorting: false,
        Cell: ({ row }) => (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ maxWidth: 520, overflowWrap: 'anywhere' }}
          >
            {row.original.details || '—'}
          </Typography>
        ),
      },
    ],
    [],
  );
  return (
    <>
      <PageHeader hideSubtitleOnPhone title={L.title} subtitle={L.subtitle} />
      <DataTable<AuditLogRow>
        mobileRow={(r) => ({
          name: r.userName || L.system,
          title: r.userName || L.system,
          lines: [formatDateTime(r.at), [r.entityType, r.ip].filter(Boolean).join(' · ')],
          status: <StatusChip label={label(r.action)} tone={tone(r)} />,
          extra: r.details ? (
            <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
              {r.details}
            </Typography>
          ) : null,
        })}
        columns={columns}
        fetchPage={listAuditLogAction}
        getRowId={(r) => r.id}
        filters={filters}
        exportColumns={exportColumns}
        exportFileName="security-log"
        searchPlaceholder={L.search}
        initialPageSize={25}
      />
    </>
  );
}
