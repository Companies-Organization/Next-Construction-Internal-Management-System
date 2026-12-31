'use client';
import Add from '@mui/icons-material/Add';
import BlockOutlined from '@mui/icons-material/BlockOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import type { MRT_ColumnDef } from 'material-react-table';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useState } from 'react';
import { listSiteExpensesAction } from '@/app/(app)/sites/actions';
import { DataTable, type FilterDef, type RowAction } from '@/components/data-table/DataTable';
import type { ExportColumn } from '@/components/data-table/export-excel';
import { StatusChip } from '@/components/feedback/StatusChip';
import { MoneyText } from '@/components/MoneyText';
import { fileUrl } from '@/lib/files';
import { formatDate, formatDateTime } from '@/lib/format';
import { sumMoney } from '@/lib/site-money';
import { PAYMENT_METHODS, PAYMENT_STATUSES } from '@/lib/sites';
import { t } from '@/lib/strings/en';
import type { ListQuery } from '@/lib/validation/list-query';
import type { ExpenseRow, ExpenseTypeTotal } from '@/server/services/site-expense.service';
import { ExpenseDialog, VoidExpenseDialog } from './ExpenseDialog';

const E = t.siteExpenses;

const exportColumns: ExportColumn<ExpenseRow>[] = [
  { header: E.cols.no, value: (e) => e.expenseNo, width: 12 },
  { header: E.cols.date, value: (e) => formatDate(e.date), width: 12 },
  { header: E.cols.type, value: (e) => e.typeName, width: 22 },
  { header: E.cols.amount, value: (e) => Number(e.amount), width: 14 },
  { header: E.cols.method, value: (e) => E.methods[e.method], width: 14 },
  { header: E.cols.reference, value: (e) => e.referenceNo, width: 16 },
  { header: E.cols.note, value: (e) => e.notes, width: 30 },
  { header: E.cols.recordedBy, value: (e) => e.recordedByName, width: 18 },
  { header: E.cols.status, value: (e) => E.statuses[e.status], width: 10 },
  { header: E.voidReason, value: (e) => e.voidReason, width: 26 },
];

/** The Expenses tab of a site: totals by type, then every expense, with add, edit and void. */
export function SiteExpenses({
  siteId,
  siteNo,
  totals,
  typeOptions,
}: {
  siteId: string;
  siteNo: string;
  totals: ExpenseTypeTotal[];
  typeOptions: { value: string; label: string }[];
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<
    null | { kind: 'add' } | { kind: 'edit'; row: ExpenseRow } | { kind: 'void'; row: ExpenseRow }
  >(null);
  const [reloadKey, setReloadKey] = useState(0);
  const saved = () => {
    setDialog(null);
    setReloadKey((k) => k + 1);
    router.refresh();
  };

  const fetchPage = useCallback(
    (q: ListQuery) => listSiteExpensesAction({ ...q, siteId }),
    [siteId],
  );
  const filters = useMemo<FilterDef[]>(
    () => [
      { id: 'date', label: E.cols.date, kind: 'dateRange' },
      { id: 'typeId', label: E.typeFilter, options: typeOptions },
      {
        id: 'method',
        label: E.methodFilter,
        options: PAYMENT_METHODS.map((m) => ({ value: m, label: E.methods[m] })),
      },
      {
        id: 'status',
        label: E.statusFilter,
        options: PAYMENT_STATUSES.map((m) => ({ value: m, label: E.statuses[m] })),
      },
    ],
    [typeOptions],
  );
  const columns = useMemo<MRT_ColumnDef<ExpenseRow>[]>(
    () => [
      {
        accessorKey: 'expenseNo',
        header: E.cols.no,
        Cell: ({ row: { original: e } }) => (
          <Box>
            <Typography
              sx={{
                fontWeight: 500,
                textDecoration: e.status === 'VOIDED' ? 'line-through' : undefined,
              }}
            >
              {e.expenseNo}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {formatDate(e.date)}
            </Typography>
          </Box>
        ),
      },
      { accessorKey: 'typeName', header: E.cols.type },
      {
        accessorKey: 'amount',
        header: E.cols.amount,
        muiTableBodyCellProps: { align: 'right' },
        muiTableHeadCellProps: { align: 'right' },
        Cell: ({ row: { original: e } }) => (
          <MoneyText value={e.amount} strike={e.status === 'VOIDED'} />
        ),
      },
      {
        accessorKey: 'method',
        header: E.cols.method,
        Cell: ({ row: { original: e } }) => (
          <Box>
            <Typography>{E.methods[e.method]}</Typography>
            {e.referenceNo ? (
              <Typography variant="body2" color="text.secondary" noWrap>
                {e.referenceNo}
              </Typography>
            ) : null}
          </Box>
        ),
      },
      {
        accessorKey: 'notes',
        header: E.cols.note,
        enableSorting: false,
        minSize: 220,
        Cell: ({ row: { original: e } }) =>
          e.status === 'VOIDED' ? (
            <Typography variant="body2" color="error.main">
              {E.voidedBy(e.voidedByName ?? '', formatDateTime(e.voidedAt), e.voidReason ?? '')}
            </Typography>
          ) : (
            <Typography variant="body2" color="text.secondary">
              {e.notes ?? ''}
            </Typography>
          ),
      },
      {
        accessorKey: 'recordedByName',
        header: E.cols.recordedBy,
        enableSorting: false,
        Cell: ({ row }) => row.original.recordedByName ?? t.siteAudit.system,
      },
      {
        accessorKey: 'status',
        header: E.cols.status,
        Cell: ({ row: { original: e } }) => (
          <StatusChip
            label={E.statuses[e.status]}
            tone={e.status === 'VOIDED' ? 'error' : 'success'}
          />
        ),
      },
    ],
    [],
  );
  const rowActions = (e: ExpenseRow): RowAction[] => [
    ...(e.billFileId
      ? [
          {
            label: E.viewBill,
            icon: <ReceiptLongOutlined />,
            onClick: () => window.open(fileUrl(e.billFileId!), '_blank', 'noopener'),
          },
        ]
      : []),
    ...(e.status === 'RECORDED'
      ? [
          {
            label: E.edit,
            icon: <EditOutlined />,
            onClick: () => setDialog({ kind: 'edit', row: e }),
          },
          {
            label: E.void,
            icon: <BlockOutlined />,
            onClick: () => setDialog({ kind: 'void', row: e }),
            danger: true,
          },
        ]
      : []),
  ];

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          flexWrap: 'wrap',
        }}
      >
        <Box>
          <Typography variant="h5" component="h2">
            {E.title}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {E.subtitle}
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<Add />} onClick={() => setDialog({ kind: 'add' })}>
          {E.add}
        </Button>
      </Box>

      {totals.length ? (
        <Card sx={{ px: 2.5, py: 1.5 }}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
            {E.byType}
          </Typography>
          {totals.map((x) => (
            <Box key={x.typeId} sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
              <Typography>{x.typeName}</Typography>
              <MoneyText value={x.total} />
            </Box>
          ))}
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              py: 0.75,
              mt: 0.5,
              borderTop: 1,
              borderColor: 'divider',
              fontWeight: 600,
            }}
          >
            <Typography sx={{ fontWeight: 600 }}>{E.total}</Typography>
            <Typography sx={{ fontWeight: 600 }}>
              <MoneyText value={sumMoney(totals.map((x) => x.total))} />
            </Typography>
          </Box>
        </Card>
      ) : null}

      <DataTable<ExpenseRow>
        mobileRow={(e) => ({
          name: e.expenseNo,
          title: e.typeName,
          lines: [
            `${e.expenseNo} · ${formatDate(e.date)}`,
            [E.methods[e.method], e.referenceNo].filter(Boolean).join(' · '),
          ],
          value: <MoneyText value={e.amount} strike={e.status === 'VOIDED'} />,
          status: (
            <StatusChip
              label={E.statuses[e.status]}
              tone={e.status === 'VOIDED' ? 'error' : 'success'}
            />
          ),
          extra:
            e.status === 'VOIDED' ? (
              <Typography variant="body2" color="error.main">
                {E.voidedBy(e.voidedByName ?? '', formatDateTime(e.voidedAt), e.voidReason ?? '')}
              </Typography>
            ) : e.notes ? (
              <Typography variant="body2" color="text.secondary">
                {e.notes}
              </Typography>
            ) : null,
        })}
        columns={columns}
        fetchPage={fetchPage}
        getRowId={(e) => e.id}
        reloadKey={reloadKey}
        filters={filters}
        exportColumns={exportColumns}
        exportFileName={`${siteNo}-expenses`}
        rowActions={rowActions}
        searchPlaceholder={E.searchPlaceholder}
        hiddenColumns={['recordedByName']}
      />

      {dialog?.kind === 'add' ? (
        <ExpenseDialog siteId={siteId} onClose={() => setDialog(null)} onSaved={saved} />
      ) : null}
      {dialog?.kind === 'edit' ? (
        <ExpenseDialog
          siteId={siteId}
          expense={dialog.row}
          onClose={() => setDialog(null)}
          onSaved={saved}
        />
      ) : null}
      {dialog?.kind === 'void' ? (
        <VoidExpenseDialog expense={dialog.row} onClose={() => setDialog(null)} onSaved={saved} />
      ) : null}
    </Box>
  );
}
