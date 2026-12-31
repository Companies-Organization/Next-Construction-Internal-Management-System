'use client';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { MRT_ColumnDef } from 'material-react-table';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { listHiresAction } from '@/app/(app)/machine-hires/actions';
import { DataTable, type FilterDef, type RowAction } from '@/components/data-table/DataTable';
import type { ExportColumn } from '@/components/data-table/export-excel';
import { StatusChip } from '@/components/feedback/StatusChip';
import { MoneyText } from '@/components/MoneyText';
import { formatDate } from '@/lib/format';
import { cmpMoney } from '@/lib/site-money';
import { t } from '@/lib/strings/en';
import type { HireRow } from '@/server/services/machine-hire.service';
import { HIRE_STATE_TONE, hireState, hireStateLabel } from './hire-ui';
import { ReturnedDialog } from './ReturnedDialog';

const H = t.machineHires;

const exportColumns: ExportColumn<HireRow>[] = [
  { header: H.f.hireNo, value: (h) => h.hireNo, width: 12 },
  { header: H.f.machine, value: (h) => h.machineDescription, width: 28 },
  { header: H.f.supplier, value: (h) => `${h.supplierNo} ${h.supplierName}`, width: 28 },
  { header: H.f.site, value: (h) => `${h.siteNo} ${h.siteName}`, width: 26 },
  { header: H.f.since, value: (h) => formatDate(h.fromDate), width: 12 },
  { header: H.f.returned, value: (h) => formatDate(h.returnedOn), width: 12 },
  { header: H.f.rateType, value: (h) => H.rateTypes[h.rateType] ?? h.rateType, width: 14 },
  { header: H.f.rate, value: (h) => Number(h.rate), width: 14 },
  { header: H.f.daysUsed, value: (h) => h.daysUsed, width: 10 },
  { header: H.f.costSoFar, value: (h) => Number(h.charge), width: 14 },
  { header: H.f.paid, value: (h) => Number(h.paid), width: 14 },
  { header: H.f.owed, value: (h) => Number(h.owed), width: 14 },
  { header: H.f.state, value: (h) => hireStateLabel(h), width: 12 },
];

/** Machinery → Rented: every hire, with days used, cost so far, paid and owed, and Returned. */
export function RentedMachinesTable({
  suppliers,
  sites,
  reloadKey = 0,
}: {
  suppliers: { value: string; label: string }[];
  sites: { value: string; label: string }[];
  reloadKey?: number;
}) {
  const router = useRouter();
  const [reload, setReload] = useState(0);
  const [returning, setReturning] = useState<HireRow | null>(null);

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'state',
        label: H.f.state,
        options: (['OPEN', 'RETURNED', 'VOIDED'] as const).map((v) => ({
          value: v,
          label: H.states[v] ?? v,
        })),
      },
      { id: 'supplierId', label: H.f.supplier, options: suppliers },
      { id: 'siteId', label: H.f.site, options: sites },
    ],
    [suppliers, sites],
  );

  const columns = useMemo<MRT_ColumnDef<HireRow>[]>(
    () => [
      {
        accessorKey: 'hireNo',
        header: H.f.machine,
        Cell: ({ row: { original: h } }) => (
          <Box sx={{ maxWidth: 280, minWidth: 0 }}>
            <Typography sx={{ fontWeight: 500 }} noWrap>
              {h.machineDescription}
            </Typography>
            <Typography variant="body2" color="text.secondary" noWrap>
              {[h.hireNo, h.replaces ? `${H.f.replaces}: ${h.replaces}` : null]
                .filter(Boolean)
                .join(' · ')}
            </Typography>
          </Box>
        ),
      },
      {
        accessorKey: 'supplierName',
        header: H.f.supplier,
        enableSorting: false,
        Cell: ({ row: { original: h } }) => (
          <Box>
            <Typography>{h.supplierName}</Typography>
            <Typography variant="body2" color="text.secondary">
              {H.rateTypes[h.rateType] ?? h.rateType}
            </Typography>
          </Box>
        ),
      },
      {
        accessorKey: 'siteName',
        header: H.f.site,
        enableSorting: false,
        Cell: ({ row: { original: h } }) => (
          <Box>
            <Typography>{h.siteName}</Typography>
            <Typography variant="body2" color="text.secondary">
              {h.siteNo}
            </Typography>
          </Box>
        ),
      },
      {
        accessorKey: 'fromDate',
        header: H.f.since,
        Cell: ({ row: { original: h } }) => (
          <Box>
            <Typography sx={{ whiteSpace: 'nowrap' }}>{formatDate(h.fromDate)}</Typography>
            {h.returnedOn ? (
              <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                {H.returned.on(formatDate(h.returnedOn))}
              </Typography>
            ) : null}
          </Box>
        ),
      },
      {
        accessorKey: 'daysUsed',
        header: H.f.daysUsed,
        enableSorting: false,
        muiTableBodyCellProps: { align: 'right' },
        muiTableHeadCellProps: { align: 'right' },
      },
      {
        accessorKey: 'charge',
        header: H.f.costSoFar,
        muiTableBodyCellProps: { align: 'right' },
        muiTableHeadCellProps: { align: 'right' },
        Cell: ({ row: { original: h } }) => (
          <MoneyText value={h.charge} strike={h.status === 'VOIDED'} />
        ),
      },
      {
        accessorKey: 'paid',
        header: H.f.paid,
        enableSorting: false,
        muiTableBodyCellProps: { align: 'right' },
        muiTableHeadCellProps: { align: 'right' },
        Cell: ({ row: { original: h } }) => <MoneyText value={h.paid} />,
      },
      {
        accessorKey: 'owed',
        header: H.f.owed,
        muiTableBodyCellProps: { align: 'right' },
        muiTableHeadCellProps: { align: 'right' },
        Cell: ({ row: { original: h } }) => (
          <MoneyText
            value={h.owed}
            color={cmpMoney(h.owed, '0') > 0 ? 'warning.dark' : 'text.secondary'}
          />
        ),
      },
      {
        accessorKey: 'status',
        header: H.f.state,
        enableSorting: false,
        Cell: ({ row: { original: h } }) => (
          <StatusChip label={hireStateLabel(h)} tone={HIRE_STATE_TONE[hireState(h)]} />
        ),
      },
    ],
    [],
  );

  const rowActions = (h: HireRow): RowAction[] => [
    {
      label: t.common.view,
      icon: <VisibilityOutlined />,
      onClick: () => router.push(`/machine-hires/${h.id}`),
    },
    ...(hireState(h) === 'OPEN'
      ? [
          {
            label: H.returned.button,
            icon: <CheckCircleOutline />,
            onClick: () => setReturning(h),
          },
        ]
      : []),
  ];

  return (
    <>
      <DataTable<HireRow>
        mobileRow={(h) => ({
          name: h.machineDescription,
          title: h.machineDescription,
          lines: [
            [h.hireNo, h.replaces ? `${H.f.replaces}: ${h.replaces}` : null]
              .filter(Boolean)
              .join(' · '),
            `${h.supplierName} · ${H.rateTypes[h.rateType] ?? h.rateType}`,
            h.siteName,
            h.returnedOn
              ? H.returned.on(formatDate(h.returnedOn))
              : `${H.f.since}: ${formatDate(h.fromDate)}`,
          ],
          value: (
            <>
              <MoneyText value={h.charge} strike={h.status === 'VOIDED'} />
              <Typography component="span" variant="body2" color="text.secondary">
                {H.f.owed}:{' '}
                <MoneyText
                  value={h.owed}
                  color={cmpMoney(h.owed, '0') > 0 ? 'warning.dark' : 'text.secondary'}
                />
              </Typography>
            </>
          ),
          status: <StatusChip label={hireStateLabel(h)} tone={HIRE_STATE_TONE[hireState(h)]} />,
        })}
        columns={columns}
        fetchPage={listHiresAction}
        getRowId={(h) => h.id}
        reloadKey={reloadKey + reload}
        filters={filters}
        exportColumns={exportColumns}
        exportFileName="rented-machines"
        rowActions={rowActions}
        onRowClick={(h) => router.push(`/machine-hires/${h.id}`)}
        searchPlaceholder={H.searchPlaceholder}
      />
      {returning ? (
        <ReturnedDialog
          hire={returning}
          onClose={() => setReturning(null)}
          onSaved={() => {
            setReturning(null);
            setReload((k) => k + 1);
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}
