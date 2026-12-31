'use client';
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
import { MachineThumb } from '@/components/MachineThumb';
import { MoneyText } from '@/components/MoneyText';
import { formatDate } from '@/lib/format';
import { MACHINE_STATUSES, METER_UNITS } from '@/lib/machines';
import { MACHINE_STATUS_TONE } from '@/lib/site-ui';
import { t } from '@/lib/strings/en';
import type { MachineRow } from '@/server/services/machine.service';
import { deleteMachineAction, listMachinesAction } from './actions';

const M = t.machines;

export const locationText = (m: Pick<MachineRow, 'locationType' | 'siteNo' | 'siteName'>) =>
  m.locationType === 'STORE' ? M.store : `${m.siteNo} · ${m.siteName}`;

export const meterText = (m: Pick<MachineRow, 'meterUnit' | 'meterReading'>) =>
  m.meterUnit === 'NONE' || !m.meterReading
    ? ''
    : `${Number(m.meterReading).toLocaleString('en-LK')} ${M.meterShort[m.meterUnit]}`;

const nextServiceText = (m: MachineRow) =>
  [
    formatDate(m.nextServiceDate),
    m.nextServiceMeter
      ? `${Number(m.nextServiceMeter).toLocaleString('en-LK')} ${M.meterShort[m.meterUnit]}`
      : '',
  ]
    .filter(Boolean)
    .join(' or ');

const exportColumns: ExportColumn<MachineRow>[] = [
  { header: M.fields.machineNo, value: (m) => m.machineNo, width: 12 },
  { header: M.fields.name, value: (m) => m.name, width: 28 },
  { header: M.fields.category, value: (m) => m.categoryName, width: 18 },
  { header: M.fields.brand, value: (m) => m.brand, width: 14 },
  { header: M.fields.model, value: (m) => m.model, width: 14 },
  { header: M.fields.serialNo, value: (m) => m.serialNo, width: 16 },
  { header: M.fields.registrationNo, value: (m) => m.registrationNo, width: 14 },
  { header: M.fields.status, value: (m) => M.statuses[m.status], width: 12 },
  { header: M.fields.location, value: (m) => locationText(m), width: 30 },
  { header: M.fields.meterReading, value: (m) => meterText(m), width: 14 },
  { header: M.fields.nextService, value: (m) => nextServiceText(m), width: 22 },
  {
    header: M.fields.purchasePrice,
    value: (m) => (m.purchasePrice ? Number(m.purchasePrice) : ''),
    width: 14,
  },
];

export function MachinesTable({
  categories,
  sites,
}: {
  categories: { value: string; label: string }[];
  sites: { value: string; label: string }[];
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const notify = useNotify();
  const [reloadKey, setReloadKey] = useState(0);

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'status',
        label: M.fields.status,
        options: MACHINE_STATUSES.map((v) => ({ value: v, label: M.statuses[v] })),
      },
      { id: 'categoryId', label: M.fields.category, options: categories },
      {
        id: 'location',
        label: M.fields.location,
        options: [{ value: 'STORE', label: M.store }, ...sites],
      },
      { id: 'serviceDue', label: M.serviceDue, options: [{ value: 'true', label: M.serviceDue }] },
      {
        id: 'waitingToReturn',
        label: M.waitingToReturn,
        options: [{ value: 'true', label: M.waitingToReturn }],
      },
      {
        id: 'meterUnit',
        label: M.fields.meterUnit,
        options: METER_UNITS.map((v) => ({ value: v, label: M.meterUnits[v] })),
      },
    ],
    [categories, sites],
  );

  const columns = useMemo<MRT_ColumnDef<MachineRow>[]>(
    () => [
      {
        accessorKey: 'name',
        header: M.fields.machine,
        Cell: ({ row: { original: m } }) => (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0, maxWidth: 300 }}>
            <MachineThumb photoFileId={m.photoFileId} />
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body1" sx={{ fontWeight: 500 }} noWrap>
                {m.name}
              </Typography>
              <Typography variant="body2" color="text.secondary" noWrap>
                {[m.machineNo, m.brand, m.model, m.registrationNo].filter(Boolean).join(' · ')}
              </Typography>
            </Box>
          </Box>
        ),
      },
      { accessorKey: 'categoryName', header: M.fields.category },
      {
        accessorKey: 'siteName',
        header: M.fields.location,
        enableSorting: false,
        Cell: ({ row: { original: m } }) => (
          <Box sx={{ maxWidth: 240 }}>
            <Typography
              variant="body1"
              noWrap
              color={m.locationType === 'STORE' ? 'text.secondary' : 'text.primary'}
            >
              {m.status === 'MISSING' || m.status === 'LOST'
                ? M.lastSeenAt(locationText(m))
                : locationText(m)}
            </Typography>
            {m.waitingToReturn ? <StatusChip label={M.waitingToReturn} tone="warning" /> : null}
          </Box>
        ),
      },
      {
        accessorKey: 'nextServiceDate',
        header: M.fields.nextService,
        Cell: ({ row: { original: m } }) => (
          <Box>
            <Typography variant="body1" sx={{ whiteSpace: 'nowrap' }}>
              {nextServiceText(m) || '—'}
            </Typography>
            {meterText(m) ? (
              <Typography variant="body2" color="text.secondary">
                {meterText(m)}
              </Typography>
            ) : null}
          </Box>
        ),
      },
      {
        accessorKey: 'purchasePrice',
        header: M.fields.purchasePrice,
        muiTableBodyCellProps: { align: 'right' },
        muiTableHeadCellProps: { align: 'right' },
        Cell: ({ row }) => <MoneyText value={row.original.purchasePrice} />,
      },
      {
        accessorKey: 'status',
        header: M.fields.status,
        Cell: ({ row: { original: m } }) => (
          <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
            <StatusChip label={M.statuses[m.status]} tone={MACHINE_STATUS_TONE[m.status]} />
            {m.serviceDue ? <StatusChip label={M.serviceDue} tone="warning" /> : null}
          </Box>
        ),
      },
    ],
    [],
  );

  const remove = async (m: MachineRow) => {
    const ok = await confirm({
      title: M.deleteTitle,
      heading: M.deleteHeading(m.name),
      body: M.deleteBody,
      confirmLabel: t.common.delete,
      destructive: true,
    });
    if (!ok) return;
    const res = await deleteMachineAction({ id: m.id });
    if (!res.ok) return notify.error(res.error);
    notify.success(M.deleted);
    setReloadKey((k) => k + 1);
  };

  const rowActions = (m: MachineRow): RowAction[] => [
    {
      label: t.common.view,
      icon: <VisibilityOutlined />,
      onClick: () => router.push(`/machines/${m.id}`),
    },
    {
      label: t.common.edit,
      icon: <EditOutlined />,
      onClick: () => router.push(`/machines/${m.id}/edit`),
    },
    {
      label: t.common.delete,
      icon: <DeleteOutline />,
      onClick: () => void remove(m),
      danger: true,
    },
  ];

  return (
    <>
      <DataTable<MachineRow>
        mobileRow={(m) => ({
          name: m.name,
          leading: <MachineThumb photoFileId={m.photoFileId} />,
          title: m.name,
          lines: [
            [m.machineNo, m.brand, m.model, m.registrationNo].filter(Boolean).join(' · '),
            m.status === 'MISSING' || m.status === 'LOST'
              ? M.lastSeenAt(locationText(m))
              : locationText(m),
          ],
          status: (
            <>
              <StatusChip label={M.statuses[m.status]} tone={MACHINE_STATUS_TONE[m.status]} />
              {m.serviceDue ? <StatusChip label={M.serviceDue} tone="warning" /> : null}
              {m.waitingToReturn ? <StatusChip label={M.waitingToReturn} tone="warning" /> : null}
            </>
          ),
        })}
        columns={columns}
        fetchPage={listMachinesAction}
        getRowId={(m) => m.id}
        reloadKey={reloadKey}
        filters={filters}
        exportColumns={exportColumns}
        exportFileName="machinery"
        rowActions={rowActions}
        onRowClick={(m) => router.push(`/machines/${m.id}`)}
        searchPlaceholder={M.searchPlaceholder}
        hiddenColumns={['categoryName', 'purchasePrice']}
      />
    </>
  );
}
