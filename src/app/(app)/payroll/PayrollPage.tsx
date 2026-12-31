'use client';
import Add from '@mui/icons-material/Add';
import BlockOutlined from '@mui/icons-material/BlockOutlined';
import PaymentsOutlined from '@mui/icons-material/PaymentsOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import type { MRT_ColumnDef } from 'material-react-table';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { DataTable, type FilterDef, type RowAction } from '@/components/data-table/DataTable';
import type { ExportColumn } from '@/components/data-table/export-excel';
import { StatusChip } from '@/components/feedback/StatusChip';
import { PageHeader } from '@/components/layout/PageHeader';
import { LinkButton } from '@/components/LinkButton';
import { MoneyText } from '@/components/MoneyText';
import { AdvanceDialog, ReasonDialog } from '@/components/payroll/PayDialogs';
import { WagesOwed } from '@/components/payroll/WagesOwed';
import { PAY_TONE, PAYMENT_TONE, RUN_TONE } from '@/components/payroll/ui';
import { formatDate } from '@/lib/format';
import { PAY_RUN_STATUSES } from '@/lib/payroll';
import { PAYMENT_METHODS, PAYMENT_STATUSES } from '@/lib/sites';
import { t } from '@/lib/strings/en';
import type { AdvanceRow, PayRunRow } from '@/server/services/payroll.service';
import { listAdvancesAction, listPayRunsAction, voidAdvanceAction } from './actions';

const P = t.payroll;
const METHODS = t.sites.payments.methods;
const period = (r: { periodFrom: string; periodTo: string }) =>
  `${formatDate(r.periodFrom)} – ${formatDate(r.periodTo)}`;

const runExport: ExportColumn<PayRunRow>[] = [
  { header: P.f.payRun, value: (r) => r.payRunNo, width: 10 },
  { header: P.f.from, value: (r) => formatDate(r.periodFrom), width: 12 },
  { header: P.f.to, value: (r) => formatDate(r.periodTo), width: 12 },
  { header: P.f.employees, value: (r) => r.employees, width: 10 },
  { header: P.f.gross, value: (r) => Number(r.grossPay), width: 14 },
  { header: P.f.advances, value: (r) => Number(r.advanceDeduction), width: 14 },
  { header: P.f.net, value: (r) => Number(r.netPay), width: 14 },
  { header: P.f.paid, value: (r) => Number(r.paid), width: 14 },
  { header: P.f.balance, value: (r) => Number(r.balance), width: 14 },
  {
    header: P.f.status,
    value: (r) => (r.status === 'CANCELLED' ? P.runStatuses.CANCELLED : P.payStatuses[r.payStatus]),
    width: 12,
  },
];

const advanceExport: ExportColumn<AdvanceRow>[] = [
  { header: P.f.advanceNo, value: (a) => a.advanceNo, width: 12 },
  { header: P.f.date, value: (a) => formatDate(a.date), width: 12 },
  { header: t.employees.fields.employeeNo, value: (a) => a.employeeNo, width: 12 },
  { header: P.f.employee, value: (a) => a.employeeName, width: 24 },
  { header: P.f.amount, value: (a) => Number(a.amount), width: 14 },
  { header: P.f.method, value: (a) => METHODS[a.method], width: 14 },
  { header: P.f.reference, value: (a) => a.referenceNo, width: 16 },
  { header: P.f.status, value: (a) => P.paymentStatuses[a.status], width: 10 },
  { header: P.f.reason, value: (a) => a.voidReason, width: 24 },
];

function RunsTable() {
  const router = useRouter();
  const filters = useMemo<FilterDef[]>(
    () => [
      { id: 'date', label: P.f.period, kind: 'dateRange' as const },
      {
        id: 'status',
        label: P.f.status,
        options: PAY_RUN_STATUSES.map((v) => ({ value: v, label: P.runStatuses[v] })),
      },
    ],
    [],
  );
  const columns = useMemo<MRT_ColumnDef<PayRunRow>[]>(
    () => [
      {
        accessorKey: 'payRunNo',
        header: P.f.payRun,
        Cell: ({ row: { original: r } }) => (
          <Box>
            <Typography sx={{ fontWeight: 500 }}>{r.payRunNo}</Typography>
            <Typography variant="body2" color="text.secondary" noWrap>
              {period(r)}
            </Typography>
          </Box>
        ),
      },
      { accessorKey: 'employees', header: P.f.employees, enableSorting: false },
      {
        accessorKey: 'grossPay',
        header: P.f.gross,
        enableSorting: false,
        Cell: ({ row }) => <MoneyText value={row.original.grossPay} />,
      },
      {
        accessorKey: 'advanceDeduction',
        header: P.f.advance,
        enableSorting: false,
        Cell: ({ row }) => <MoneyText value={row.original.advanceDeduction} />,
      },
      {
        accessorKey: 'netPay',
        header: P.f.net,
        Cell: ({ row }) => (
          <MoneyText value={row.original.netPay} strike={row.original.status === 'CANCELLED'} />
        ),
      },
      {
        accessorKey: 'balance',
        header: P.f.balance,
        enableSorting: false,
        Cell: ({ row: { original: r } }) => (
          <MoneyText
            value={r.balance}
            color={r.status === 'ACTIVE' && r.balance !== '0.00' ? 'warning.dark' : undefined}
          />
        ),
      },
      {
        accessorKey: 'status',
        header: P.f.status,
        enableSorting: false,
        Cell: ({ row: { original: r } }) =>
          r.status === 'CANCELLED' ? (
            <StatusChip label={P.runStatuses.CANCELLED} tone={RUN_TONE.CANCELLED} />
          ) : (
            <StatusChip label={P.payStatuses[r.payStatus]} tone={PAY_TONE[r.payStatus]} />
          ),
      },
    ],
    [],
  );
  const rowActions = (r: PayRunRow): RowAction[] => [
    {
      label: t.common.view,
      icon: <VisibilityOutlined />,
      onClick: () => router.push(`/payroll/${r.id}`),
    },
  ];
  return (
    <DataTable<PayRunRow>
      mobileRow={(r) => ({
        name: r.payRunNo,
        title: r.payRunNo,
        lines: [period(r), `${P.f.employees}: ${r.employees}`],
        value: (
          <>
            <MoneyText value={r.netPay} strike={r.status === 'CANCELLED'} />
            <Typography component="span" variant="body2" color="text.secondary">
              {P.f.balance}:{' '}
              <MoneyText
                value={r.balance}
                color={r.status === 'ACTIVE' && r.balance !== '0.00' ? 'warning.dark' : undefined}
              />
            </Typography>
          </>
        ),
        status:
          r.status === 'CANCELLED' ? (
            <StatusChip label={P.runStatuses.CANCELLED} tone={RUN_TONE.CANCELLED} />
          ) : (
            <StatusChip label={P.payStatuses[r.payStatus]} tone={PAY_TONE[r.payStatus]} />
          ),
      })}
      columns={columns}
      fetchPage={listPayRunsAction}
      getRowId={(r) => r.id}
      filters={filters}
      exportColumns={runExport}
      exportFileName="pay-runs"
      rowActions={rowActions}
      onRowClick={(r) => router.push(`/payroll/${r.id}`)}
      searchPlaceholder={P.searchRuns}
    />
  );
}

function AdvancesTable({ reloadKey, onChanged }: { reloadKey: number; onChanged: () => void }) {
  const router = useRouter();
  const [voiding, setVoiding] = useState<AdvanceRow | null>(null);
  const filters = useMemo<FilterDef[]>(
    () => [
      { id: 'date', label: P.f.date, kind: 'dateRange' as const },
      {
        id: 'status',
        label: P.f.status,
        options: PAYMENT_STATUSES.map((v) => ({ value: v, label: P.paymentStatuses[v] })),
      },
      {
        id: 'method',
        label: P.f.method,
        options: PAYMENT_METHODS.map((v) => ({ value: v, label: METHODS[v] })),
      },
    ],
    [],
  );
  const columns = useMemo<MRT_ColumnDef<AdvanceRow>[]>(
    () => [
      {
        accessorKey: 'advanceNo',
        header: P.f.advanceNo,
        enableSorting: false,
        Cell: ({ row }) => (
          <Box component="span" sx={{ whiteSpace: 'nowrap', fontWeight: 500 }}>
            {row.original.advanceNo}
          </Box>
        ),
      },
      {
        accessorKey: 'employeeName',
        header: P.f.employee,
        enableSorting: false,
        Cell: ({ row: { original: a } }) => (
          <Box>
            <Typography>{a.employeeName}</Typography>
            <Typography variant="body2" color="text.secondary">
              {a.employeeNo}
            </Typography>
          </Box>
        ),
      },
      {
        accessorKey: 'date',
        header: P.f.date,
        enableSorting: false,
        Cell: ({ row }) => formatDate(row.original.date),
      },
      {
        accessorKey: 'amount',
        header: P.f.amount,
        enableSorting: false,
        Cell: ({ row: { original: a } }) => (
          <MoneyText value={a.amount} strike={a.status === 'VOIDED'} />
        ),
      },
      {
        accessorKey: 'method',
        header: P.f.method,
        enableSorting: false,
        Cell: ({ row: { original: a } }) => (
          <Box>
            <Typography>{METHODS[a.method]}</Typography>
            {a.referenceNo ? (
              <Typography variant="body2" color="text.secondary">
                {a.referenceNo}
              </Typography>
            ) : null}
          </Box>
        ),
      },
      {
        accessorKey: 'status',
        header: P.f.status,
        enableSorting: false,
        Cell: ({ row: { original: a } }) => (
          <StatusChip label={P.paymentStatuses[a.status]} tone={PAYMENT_TONE[a.status]} />
        ),
      },
    ],
    [],
  );
  const rowActions = (a: AdvanceRow): RowAction[] => [
    {
      label: t.common.view,
      icon: <VisibilityOutlined />,
      onClick: () => router.push(`/employees/${a.employeeId}`),
    },
    ...(a.status === 'RECORDED'
      ? [
          {
            label: P.dialogs.void,
            icon: <BlockOutlined />,
            onClick: () => setVoiding(a),
            danger: true,
          },
        ]
      : []),
  ];
  return (
    <>
      <DataTable<AdvanceRow>
        mobileRow={(a) => ({
          name: a.advanceNo,
          title: a.employeeName,
          lines: [
            `${a.advanceNo} · ${formatDate(a.date)}`,
            [METHODS[a.method], a.referenceNo].filter(Boolean).join(' · '),
          ],
          value: <MoneyText value={a.amount} strike={a.status === 'VOIDED'} />,
          status: <StatusChip label={P.paymentStatuses[a.status]} tone={PAYMENT_TONE[a.status]} />,
        })}
        columns={columns}
        fetchPage={listAdvancesAction}
        getRowId={(a) => a.id}
        reloadKey={reloadKey}
        filters={filters}
        exportColumns={advanceExport}
        exportFileName="advances"
        rowActions={rowActions}
        searchPlaceholder={P.searchAdvances}
      />
      {voiding ? (
        <ReasonDialog
          id={voiding.id}
          title={P.dialogs.voidAdvanceTitle(voiding.advanceNo)}
          subtitle={P.dialogs.voidSubtitle}
          submitLabel={P.dialogs.void}
          doneMessage={P.dialogs.voided}
          action={voidAdvanceAction}
          onClose={() => setVoiding(null)}
          onSaved={() => {
            setVoiding(null);
            onChanged();
          }}
        />
      ) : null}
    </>
  );
}

export function PayrollPage() {
  const [tab, setTab] = useState<'runs' | 'owed' | 'advances'>('runs');
  const [advanceOpen, setAdvanceOpen] = useState(false);
  const [reload, setReload] = useState(0);
  return (
    <>
      <PageHeader
        hideSubtitleOnPhone
        title={P.title}
        subtitle={P.subtitle}
        actions={
          <>
            <Button
              variant="outlined"
              startIcon={<PaymentsOutlined />}
              onClick={() => setAdvanceOpen(true)}
            >
              {P.giveAdvance}
            </Button>
            <LinkButton href="/payroll/new" variant="contained" startIcon={<Add />}>
              {P.newRun}
            </LinkButton>
          </>
        }
      />
      <Card sx={{ mb: 2.5 }}>
        <Tabs value={tab} onChange={(_e, v: typeof tab) => setTab(v)} sx={{ px: 2 }}>
          <Tab value="runs" label={P.tabs.runs} />
          <Tab value="owed" label={P.owed.tab} />
          <Tab value="advances" label={P.tabs.advances} />
        </Tabs>
      </Card>
      {tab === 'runs' ? (
        <RunsTable />
      ) : tab === 'owed' ? (
        <WagesOwed />
      ) : (
        <AdvancesTable reloadKey={reload} onChanged={() => setReload((k) => k + 1)} />
      )}
      {advanceOpen ? (
        <AdvanceDialog
          onClose={() => setAdvanceOpen(false)}
          onSaved={() => {
            setAdvanceOpen(false);
            setTab('advances');
            setReload((k) => k + 1);
          }}
        />
      ) : null}
    </>
  );
}
