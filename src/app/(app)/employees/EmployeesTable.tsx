'use client';
import Add from '@mui/icons-material/Add';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import EditOutlined from '@mui/icons-material/EditOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { MRT_ColumnDef } from 'material-react-table';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { DataTable, type FilterDef, type RowAction } from '@/components/data-table/DataTable';
import type { ExportColumn } from '@/components/data-table/export-excel';
import { useConfirm } from '@/components/feedback/ConfirmProvider';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { StatusChip, type StatusTone } from '@/components/feedback/StatusChip';
import { PageHeader } from '@/components/layout/PageHeader';
import { LinkButton } from '@/components/LinkButton';
import { PersonAvatar } from '@/components/PersonAvatar';
import { TodayChip } from '@/components/attendance/TodayChip';
import { TODAY_STATUSES } from '@/lib/attendance';
import {
  EMPLOYEE_STATUSES,
  EMPLOYMENT_TYPES,
  SKILL_LEVELS,
  type EmployeeStatus,
} from '@/lib/employees';
import { formatDate } from '@/lib/format';
import { formatPhone } from '@/lib/phone';
import { DISTRICTS, PROVINCES } from '@/lib/sri-lanka';
import { t } from '@/lib/strings/en';
import type { EmployeeRow } from '@/server/services/employee.service';
import { deleteEmployeeAction, listEmployeesAction } from './actions';

const S = t.employees;

export const STATUS_TONE: Record<EmployeeStatus, StatusTone> = {
  ACTIVE: 'success',
  INACTIVE: 'neutral',
  LEFT: 'warning',
};

const exportColumns: ExportColumn<EmployeeRow>[] = [
  { header: S.fields.employeeNo, value: (e) => e.employeeNo, width: 12 },
  { header: S.fields.firstName, value: (e) => e.firstName, width: 18 },
  { header: S.fields.lastName, value: (e) => e.lastName, width: 18 },
  { header: S.fields.callingName, value: (e) => e.callingName, width: 14 },
  { header: S.fields.nic, value: (e) => e.nic, width: 14 },
  { header: S.fields.type, value: (e) => e.typeName, width: 18 },
  { header: S.fields.skillLevel, value: (e) => S.skillLevels[e.skillLevel], width: 14 },
  { header: S.fields.employmentType, value: (e) => S.employmentTypes[e.employmentType], width: 14 },
  {
    header: S.fields.phone,
    value: (e) => (e.primaryPhone ? formatPhone(e.primaryPhone) : ''),
    width: 15,
  },
  { header: S.fields.city, value: (e) => e.city, width: 16 },
  { header: S.fields.district, value: (e) => e.district, width: 14 },
  { header: S.fields.province, value: (e) => e.province, width: 14 },
  { header: S.fields.status, value: (e) => S.statuses[e.status], width: 10 },
  { header: S.fields.joinDate, value: (e) => formatDate(e.joinDate), width: 12 },
];

export function EmployeesTable({
  types,
  cities,
}: {
  types: { value: string; label: string }[];
  cities: string[];
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const notify = useNotify();
  const [reloadKey, setReloadKey] = useState(0);

  const filters = useMemo<FilterDef[]>(
    () => [
      { id: 'primaryTypeId', label: S.fields.type, options: types },
      {
        id: 'today',
        label: t.workforce.today,
        options: TODAY_STATUSES.map((v) => ({ value: v, label: t.workforce.todayStatuses[v] })),
      },
      {
        id: 'status',
        label: S.fields.status,
        options: EMPLOYEE_STATUSES.map((v) => ({ value: v, label: S.statuses[v] })),
      },
      {
        id: 'employmentType',
        label: S.fields.employmentType,
        options: EMPLOYMENT_TYPES.map((v) => ({ value: v, label: S.employmentTypes[v] })),
      },
      {
        id: 'skillLevel',
        label: S.fields.skillLevel,
        options: SKILL_LEVELS.map((v) => ({ value: v, label: S.skillLevels[v] })),
      },
      {
        id: 'province',
        label: S.fields.province,
        options: PROVINCES.map((v) => ({ value: v, label: v })),
      },
      {
        id: 'district',
        label: S.fields.district,
        options: DISTRICTS.map((v) => ({ value: v, label: v })),
      },
      { id: 'city', label: S.fields.city, options: cities.map((v) => ({ value: v, label: v })) },
    ],
    [types, cities],
  );

  const columns = useMemo<MRT_ColumnDef<EmployeeRow>[]>(
    () => [
      {
        accessorKey: 'firstName',
        header: S.fields.name,
        Cell: ({ row: { original: e } }) => (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
            <PersonAvatar name={`${e.firstName} ${e.lastName}`} photoFileId={e.photoFileId} />
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body1" sx={{ fontWeight: 500 }} noWrap>
                {e.firstName} {e.lastName}
              </Typography>
              <Typography variant="body2" color="text.secondary" noWrap>
                {e.employeeNo}
                {e.callingName ? ` · "${e.callingName}"` : ''}
              </Typography>
            </Box>
          </Box>
        ),
      },
      {
        accessorKey: 'typeName',
        header: S.fields.type,
        Cell: ({ row: { original: e } }) => (
          <Box>
            <Typography variant="body1">{e.typeName}</Typography>
            <Typography variant="body2" color="text.secondary">
              {S.skillLevels[e.skillLevel]}
            </Typography>
          </Box>
        ),
      },
      {
        accessorKey: 'primaryPhone',
        header: S.fields.phone,
        enableSorting: false,
        Cell: ({ row: { original: e } }) => (
          <Box component="span" sx={{ whiteSpace: 'nowrap' }}>
            {e.primaryPhone ? formatPhone(e.primaryPhone) : t.common.notSet}
          </Box>
        ),
      },
      {
        accessorKey: 'city',
        header: S.fields.location,
        Cell: ({ row: { original: e } }) => (
          <Box>
            <Typography variant="body1">{e.city}</Typography>
            <Typography variant="body2" color="text.secondary">
              {e.district}
            </Typography>
          </Box>
        ),
      },
      {
        accessorKey: 'employmentType',
        header: S.fields.employmentType,
        Cell: ({ row }) => S.employmentTypes[row.original.employmentType],
      },
      { accessorKey: 'nic', header: S.fields.nic, enableSorting: false },
      {
        accessorKey: 'joinDate',
        header: S.fields.joinDate,
        Cell: ({ row }) => formatDate(row.original.joinDate),
      },
      {
        accessorKey: 'today',
        header: t.workforce.today,
        enableSorting: false,
        Cell: ({ row: { original: e } }) =>
          e.today && e.status === 'ACTIVE' ? <TodayChip info={e.today} /> : '—',
      },
      {
        accessorKey: 'status',
        header: S.fields.status,
        Cell: ({ row: { original: e } }) => (
          <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
            <StatusChip label={S.statuses[e.status]} tone={STATUS_TONE[e.status]} />
            {e.doNotRehire ? <StatusChip label={S.fields.doNotRehire} tone="error" /> : null}
          </Box>
        ),
      },
    ],
    [],
  );

  const remove = async (e: EmployeeRow) => {
    const ok = await confirm({
      title: S.deleteTitle,
      heading: S.deleteHeading(`${e.firstName} ${e.lastName}`),
      body: S.deleteBody,
      confirmLabel: t.common.delete,
      destructive: true,
    });
    if (!ok) return;
    const res = await deleteEmployeeAction({ id: e.id });
    if (!res.ok) return notify.error(res.error);
    notify.success(S.deleted);
    setReloadKey((k) => k + 1);
  };

  const rowActions = (e: EmployeeRow): RowAction[] => [
    {
      label: t.common.view,
      icon: <VisibilityOutlined />,
      onClick: () => router.push(`/employees/${e.id}`),
    },
    {
      label: t.common.edit,
      icon: <EditOutlined />,
      onClick: () => router.push(`/employees/${e.id}/edit`),
    },
    {
      label: t.common.delete,
      icon: <DeleteOutline />,
      onClick: () => void remove(e),
      danger: true,
    },
  ];

  return (
    <>
      <PageHeader
        hideSubtitleOnPhone
        title={S.title}
        subtitle={S.subtitle}
        actions={
          <LinkButton href="/employees/new" variant="contained" startIcon={<Add />}>
            {S.add}
          </LinkButton>
        }
      />
      <DataTable<EmployeeRow>
        mobileRow={(e) => ({
          name: `${e.firstName} ${e.lastName}`,
          leading: (
            <PersonAvatar name={`${e.firstName} ${e.lastName}`} photoFileId={e.photoFileId} />
          ),
          title: `${e.firstName} ${e.lastName}`,
          lines: [
            `${e.typeName} · ${S.skillLevels[e.skillLevel]}`,
            [e.employeeNo, e.city].filter(Boolean).join(' · '),
          ],
          status: (
            <>
              <StatusChip label={S.statuses[e.status]} tone={STATUS_TONE[e.status]} />
              {e.doNotRehire ? <StatusChip label={S.fields.doNotRehire} tone="error" /> : null}
            </>
          ),
          phone: e.primaryPhone,
        })}
        columns={columns}
        fetchPage={listEmployeesAction}
        getRowId={(e) => e.id}
        reloadKey={reloadKey}
        filters={filters}
        exportColumns={exportColumns}
        exportFileName="employees"
        rowActions={rowActions}
        onRowClick={(e) => router.push(`/employees/${e.id}`)}
        searchPlaceholder={S.searchPlaceholder}
        hiddenColumns={['nic', 'joinDate', 'employmentType']}
      />
    </>
  );
}
