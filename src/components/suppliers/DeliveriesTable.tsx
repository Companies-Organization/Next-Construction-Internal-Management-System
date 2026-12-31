'use client';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { MRT_ColumnDef } from 'material-react-table';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import { DataTable, type FilterDef, type RowAction } from '@/components/data-table/DataTable';
import type { ExportColumn } from '@/components/data-table/export-excel';
import { StatusChip } from '@/components/feedback/StatusChip';
import { MoneyText } from '@/components/MoneyText';
import { PAY_TONE } from '@/components/payroll/ui';
import { formatDate } from '@/lib/format';
import { cmpMoney } from '@/lib/site-money';
import { PAYMENT_STATUSES } from '@/lib/sites';
import { t } from '@/lib/strings/en';
import { BILL_PAY_STATUSES } from '@/lib/suppliers';
import type { ListQuery } from '@/lib/validation/list-query';
import { listDeliveriesAction } from '@/app/(app)/suppliers/actions';
import type { DeliveryRow } from '@/server/services/supplier.service';

const DL = t.deliveries;

const exportColumns: ExportColumn<DeliveryRow>[] = [
  { header: DL.f.deliveryNo, value: (d) => d.deliveryNo, width: 12 },
  { header: DL.f.date, value: (d) => formatDate(d.deliveryDate), width: 12 },
  { header: DL.f.supplier, value: (d) => `${d.supplierNo} ${d.supplierName}`, width: 26 },
  { header: DL.f.site, value: (d) => `${d.siteNo} ${d.siteName}`, width: 26 },
  { header: DL.f.billNo, value: (d) => d.billNo, width: 12 },
  { header: DL.f.items, value: (d) => d.items, width: 40 },
  { header: DL.f.itemsTotal, value: (d) => Number(d.itemsTotal), width: 14 },
  { header: DL.f.transport, value: (d) => Number(d.transportCharge), width: 12 },
  { header: DL.f.total, value: (d) => Number(d.total), width: 14 },
  { header: DL.f.paid, value: (d) => Number(d.paid), width: 14 },
  { header: DL.f.balance, value: (d) => Number(d.balance), width: 14 },
  {
    header: DL.f.status,
    value: (d) => (d.status === 'VOIDED' ? DL.statuses.VOIDED : DL.payStatuses[d.payStatus]),
    width: 12,
  },
];

/**
 * Delivery bills. On a supplier or site page, `fixed` limits the list to that supplier or site
 * (and hides that column and filter).
 */
export function DeliveriesTable({
  fixed,
  reloadKey,
  suppliers,
  sites,
}: {
  fixed?: { id: 'supplierId' | 'siteId'; value: string };
  reloadKey?: number;
  suppliers?: { value: string; label: string }[];
  sites?: { value: string; label: string }[];
}) {
  const router = useRouter();
  const fetchPage = useCallback(
    (q: ListQuery) =>
      listDeliveriesAction(
        fixed
          ? {
              ...q,
              columnFilters: [...(q.columnFilters ?? []), { id: fixed.id, value: [fixed.value] }],
            }
          : q,
      ),
    [fixed],
  );
  const filters = useMemo<FilterDef[]>(
    () => [
      { id: 'date', label: DL.f.date, kind: 'dateRange' as const },
      {
        id: 'payStatus',
        label: DL.f.payStatus,
        options: BILL_PAY_STATUSES.map((v) => ({ value: v, label: DL.payStatuses[v] })),
      },
      ...(suppliers && fixed?.id !== 'supplierId'
        ? [{ id: 'supplierId', label: DL.f.supplier, options: suppliers }]
        : []),
      ...(sites && fixed?.id !== 'siteId'
        ? [{ id: 'siteId', label: DL.f.site, options: sites }]
        : []),
      {
        id: 'status',
        label: DL.f.status,
        options: PAYMENT_STATUSES.map((v) => ({ value: v, label: DL.statuses[v] })),
      },
    ],
    [suppliers, sites, fixed?.id],
  );
  const columns = useMemo<MRT_ColumnDef<DeliveryRow>[]>(
    () => [
      {
        accessorKey: 'deliveryNo',
        header: DL.f.deliveryNo,
        Cell: ({ row: { original: d } }) => (
          <Box>
            <Typography sx={{ fontWeight: 500, whiteSpace: 'nowrap' }}>{d.deliveryNo}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
              {formatDate(d.deliveryDate)}
              {d.billNo ? ` · ${d.billNo}` : ''}
            </Typography>
          </Box>
        ),
      },
      ...(fixed?.id === 'supplierId'
        ? []
        : [
            {
              accessorKey: 'supplierName',
              header: DL.f.supplier,
              enableSorting: false,
              Cell: ({ row: { original: d } }: { row: { original: DeliveryRow } }) => (
                <Box>
                  <Typography>{d.supplierName}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {d.supplierNo}
                  </Typography>
                </Box>
              ),
            } satisfies MRT_ColumnDef<DeliveryRow>,
          ]),
      ...(fixed?.id === 'siteId'
        ? []
        : [
            {
              accessorKey: 'siteName',
              header: DL.f.site,
              enableSorting: false,
              Cell: ({ row: { original: d } }: { row: { original: DeliveryRow } }) => (
                <Box>
                  <Typography>{d.siteName}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {d.siteNo}
                  </Typography>
                </Box>
              ),
            } satisfies MRT_ColumnDef<DeliveryRow>,
          ]),
      {
        accessorKey: 'items',
        header: DL.f.items,
        enableSorting: false,
        Cell: ({ row }) => (
          <Typography variant="body2" sx={{ maxWidth: 260 }}>
            {row.original.items}
          </Typography>
        ),
      },
      {
        accessorKey: 'total',
        header: DL.f.total,
        Cell: ({ row: { original: d } }) => (
          <MoneyText value={d.total} strike={d.status === 'VOIDED'} />
        ),
      },
      {
        accessorKey: 'balance',
        header: DL.f.balance,
        enableSorting: false,
        Cell: ({ row: { original: d } }) => (
          <MoneyText
            value={d.balance}
            color={cmpMoney(d.balance, '0') > 0 ? 'warning.dark' : 'text.secondary'}
          />
        ),
      },
      {
        accessorKey: 'payStatus',
        header: DL.f.status,
        enableSorting: false,
        Cell: ({ row: { original: d } }) =>
          d.status === 'VOIDED' ? (
            <StatusChip label={DL.statuses.VOIDED} tone="neutral" />
          ) : (
            <StatusChip label={DL.payStatuses[d.payStatus]} tone={PAY_TONE[d.payStatus]} />
          ),
      },
    ],
    [fixed?.id],
  );
  const rowActions = (d: DeliveryRow): RowAction[] => [
    {
      label: t.common.view,
      icon: <VisibilityOutlined />,
      onClick: () => router.push(`/deliveries/${d.id}`),
    },
  ];
  return (
    <DataTable<DeliveryRow>
      mobileRow={(d) => ({
        name: d.deliveryNo,
        title: d.deliveryNo,
        lines: [
          [formatDate(d.deliveryDate), d.billNo].filter(Boolean).join(' · '),
          fixed?.id === 'supplierId' ? null : d.supplierName,
          fixed?.id === 'siteId' ? null : d.siteName,
          fixed ? d.items : null,
        ],
        value: (
          <>
            <MoneyText value={d.total} strike={d.status === 'VOIDED'} />
            <Typography component="span" variant="body2" color="text.secondary">
              {DL.f.balance}:{' '}
              <MoneyText
                value={d.balance}
                color={cmpMoney(d.balance, '0') > 0 ? 'warning.dark' : 'text.secondary'}
              />
            </Typography>
          </>
        ),
        status:
          d.status === 'VOIDED' ? (
            <StatusChip label={DL.statuses.VOIDED} tone="neutral" />
          ) : (
            <StatusChip label={DL.payStatuses[d.payStatus]} tone={PAY_TONE[d.payStatus]} />
          ),
      })}
      columns={columns}
      fetchPage={fetchPage}
      getRowId={(d) => d.id}
      reloadKey={reloadKey}
      filters={filters}
      exportColumns={exportColumns}
      exportFileName="deliveries"
      rowActions={rowActions}
      onRowClick={(d) => router.push(`/deliveries/${d.id}`)}
      searchPlaceholder={DL.searchPlaceholder}
      hiddenColumns={fixed ? [] : ['items']}
    />
  );
}
