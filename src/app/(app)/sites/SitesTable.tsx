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
import { StatusChip } from '@/components/feedback/StatusChip';
import { PageHeader } from '@/components/layout/PageHeader';
import { LinkButton } from '@/components/LinkButton';
import { MoneyText } from '@/components/MoneyText';
import { formatDate } from '@/lib/format';
import { SITE_STATUS_TONE } from '@/lib/site-ui';
import { BUDGET_LEVELS } from '@/lib/site-costs';
import { SITE_STATUSES } from '@/lib/sites';
import { DISTRICTS, PROVINCES } from '@/lib/sri-lanka';
import { t } from '@/lib/strings/en';
import type { Option, SiteRow } from '@/server/services/site.service';
import { deleteSiteAction, listSitesAction } from './actions';

const S = t.sites;
const C = t.siteCosts;

const exportColumns: ExportColumn<SiteRow>[] = [
  { header: S.fields.siteNo, value: (s) => s.siteNo, width: 12 },
  { header: S.fields.name, value: (s) => s.name, width: 30 },
  { header: S.fields.client, value: (s) => `${s.clientName} (${s.clientNo})`, width: 28 },
  { header: S.fields.workType, value: (s) => s.workTypeName, width: 18 },
  { header: S.fields.contractType, value: (s) => s.contractTypeName, width: 18 },
  { header: S.fields.status, value: (s) => S.statuses[s.status], width: 12 },
  { header: S.fields.city, value: (s) => s.city, width: 14 },
  { header: S.fields.district, value: (s) => s.district, width: 14 },
  { header: S.fields.supervisor, value: (s) => s.supervisorName, width: 20 },
  { header: S.fields.startDate, value: (s) => formatDate(s.startDate), width: 12 },
  { header: S.fields.expectedEndDate, value: (s) => formatDate(s.expectedEndDate), width: 12 },
  { header: S.money.totalDue, value: (s) => Number(s.contractValue), width: 16 },
  { header: S.money.received, value: (s) => Number(s.received), width: 16 },
  { header: S.money.outstanding, value: (s) => Number(s.outstanding), width: 16 },
  { header: C.costSoFar, value: (s) => Number(s.cost), width: 16 },
  { header: C.budget, value: (s) => (s.budget ? Number(s.budget) : null), width: 16 },
  { header: '%', value: (s) => s.budgetUsedPercent, width: 8 },
  { header: C.profitShort, value: (s) => Number(s.profit), width: 16 },
];

interface Props {
  clients: Option[];
  workTypes: Option[];
  contractTypes: Option[];
  supervisors: Option[];
  cities: string[];
}

export function SitesTable({ clients, workTypes, contractTypes, supervisors, cities }: Props) {
  const router = useRouter();
  const confirm = useConfirm();
  const notify = useNotify();
  const [reloadKey, setReloadKey] = useState(0);

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'budgetLevel',
        label: C.budgetFilter,
        options: [
          ...BUDGET_LEVELS.map((v) => ({ value: v, label: C.levels[v] })),
          { value: 'NONE', label: C.noBudgetShort },
        ],
      },
      {
        id: 'profit',
        label: C.profitFilter,
        options: [
          { value: 'profit', label: C.profitOptions.profit },
          { value: 'loss', label: C.profitOptions.loss },
        ],
      },
      {
        id: 'status',
        label: S.fields.status,
        options: SITE_STATUSES.map((v) => ({ value: v, label: S.statuses[v] })),
      },
      { id: 'workTypeId', label: S.fields.workType, options: workTypes },
      {
        id: 'contractTypeId',
        label: S.fields.contractType,
        options: contractTypes.map(({ value, label }) => ({ value, label })),
      },
      { id: 'clientId', label: S.fields.client, options: clients },
      { id: 'supervisorId', label: S.fields.supervisor, options: supervisors },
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
    [clients, workTypes, contractTypes, supervisors, cities],
  );

  const columns = useMemo<MRT_ColumnDef<SiteRow>[]>(
    () => [
      {
        accessorKey: 'name',
        header: S.fields.site,
        Cell: ({ row: { original: s } }) => (
          <Box sx={{ minWidth: 0, maxWidth: 280 }}>
            <Typography variant="body1" sx={{ fontWeight: 500 }} noWrap>
              {s.name}
            </Typography>
            <Typography variant="body2" color="text.secondary" noWrap>
              {s.siteNo} · {s.workTypeName}
            </Typography>
          </Box>
        ),
      },
      {
        accessorKey: 'clientName',
        header: S.fields.client,
        Cell: ({ row: { original: s } }) => (
          <Box sx={{ minWidth: 0, maxWidth: 220 }}>
            <Typography variant="body1" noWrap>
              {s.clientName}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {s.clientNo}
            </Typography>
          </Box>
        ),
      },
      {
        accessorKey: 'city',
        header: S.fields.location,
        Cell: ({ row: { original: s } }) => (
          <Box>
            <Typography variant="body1">{s.city}</Typography>
            <Typography variant="body2" color="text.secondary">
              {s.district}
            </Typography>
          </Box>
        ),
      },
      {
        accessorKey: 'contractValue',
        header: S.money.totalDue,
        muiTableBodyCellProps: { align: 'right' },
        muiTableHeadCellProps: { align: 'right' },
        Cell: ({ row: { original: s } }) => (
          <Box>
            <Typography variant="body1">
              <MoneyText value={s.contractValue} />
            </Typography>
            <Typography
              variant="body2"
              color={Number(s.outstanding) > 0 ? 'warning.dark' : 'success.dark'}
            >
              {Number(s.outstanding) > 0 ? (
                <MoneyText value={s.outstanding} />
              ) : (
                S.plan.stageStatuses.PAID
              )}
            </Typography>
          </Box>
        ),
      },
      {
        accessorKey: 'cost',
        header: C.costSoFar,
        enableSorting: false,
        muiTableBodyCellProps: { align: 'right' },
        muiTableHeadCellProps: { align: 'right' },
        Cell: ({ row: { original: s } }) => (
          <Box>
            <Typography variant="body1">
              <MoneyText value={s.cost} />
            </Typography>
            {s.budgetLevel ? (
              <Typography
                variant="body2"
                color={
                  s.budgetLevel === 'OVER'
                    ? 'error.main'
                    : s.budgetLevel === 'NEAR'
                      ? 'warning.dark'
                      : 'text.secondary'
                }
              >
                {C.budgetShort(s.budgetUsedPercent ?? 0)}
              </Typography>
            ) : (
              <Typography variant="body2" color="text.secondary">
                {C.noBudgetShort}
              </Typography>
            )}
          </Box>
        ),
      },
      {
        accessorKey: 'profit',
        header: C.profitShort,
        enableSorting: false,
        muiTableBodyCellProps: { align: 'right' },
        muiTableHeadCellProps: { align: 'right' },
        Cell: ({ row: { original: s } }) => (
          <MoneyText
            value={s.profit}
            color={Number(s.profit) < 0 ? 'error.main' : 'success.dark'}
          />
        ),
      },
      { accessorKey: 'contractTypeName', header: S.fields.contractType, enableSorting: false },
      {
        accessorKey: 'supervisorName',
        header: S.fields.supervisor,
        enableSorting: false,
        Cell: ({ row }) => row.original.supervisorName ?? '—',
      },
      {
        accessorKey: 'expectedEndDate',
        header: S.fields.dates,
        Cell: ({ row: { original: s } }) => (
          <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }}>
            {formatDate(s.startDate) || '—'} → {formatDate(s.expectedEndDate) || '—'}
          </Typography>
        ),
      },
      {
        accessorKey: 'status',
        header: S.fields.status,
        Cell: ({ row: { original: s } }) => (
          <StatusChip label={S.statuses[s.status]} tone={SITE_STATUS_TONE[s.status]} />
        ),
      },
    ],
    [],
  );

  const remove = async (s: SiteRow) => {
    const ok = await confirm({
      title: S.deleteTitle,
      heading: S.deleteHeading(s.name),
      body: S.deleteBody,
      confirmLabel: t.common.delete,
      destructive: true,
    });
    if (!ok) return;
    const res = await deleteSiteAction({ id: s.id });
    if (!res.ok) return notify.error(res.error);
    notify.success(S.deleted);
    setReloadKey((k) => k + 1);
  };

  const rowActions = (s: SiteRow): RowAction[] => [
    {
      label: t.common.view,
      icon: <VisibilityOutlined />,
      onClick: () => router.push(`/sites/${s.id}`),
    },
    {
      label: t.common.edit,
      icon: <EditOutlined />,
      onClick: () => router.push(`/sites/${s.id}/edit`),
    },
    {
      label: t.common.delete,
      icon: <DeleteOutline />,
      onClick: () => void remove(s),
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
          <LinkButton href="/sites/new" variant="contained" startIcon={<Add />}>
            {S.add}
          </LinkButton>
        }
      />
      <DataTable<SiteRow>
        mobileRow={(s) => ({
          name: s.name,
          title: s.name,
          lines: [
            `${s.siteNo} · ${s.workTypeName}`,
            [s.clientName, s.city].filter(Boolean).join(' · '),
          ],
          value: (
            <>
              <MoneyText value={s.contractValue} />
              <Typography
                component="span"
                variant="body2"
                color={Number(s.outstanding) > 0 ? 'warning.dark' : 'success.dark'}
              >
                {Number(s.outstanding) > 0 ? (
                  <MoneyText value={s.outstanding} />
                ) : (
                  S.plan.stageStatuses.PAID
                )}
              </Typography>
            </>
          ),
          status: <StatusChip label={S.statuses[s.status]} tone={SITE_STATUS_TONE[s.status]} />,
        })}
        columns={columns}
        fetchPage={listSitesAction}
        getRowId={(s) => s.id}
        reloadKey={reloadKey}
        filters={filters}
        exportColumns={exportColumns}
        exportFileName="sites"
        rowActions={rowActions}
        onRowClick={(s) => router.push(`/sites/${s.id}`)}
        searchPlaceholder={S.searchPlaceholder}
        hiddenColumns={['contractTypeName', 'supervisorName', 'expectedEndDate']}
      />
    </>
  );
}
