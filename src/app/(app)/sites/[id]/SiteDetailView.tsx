'use client';
import Add from '@mui/icons-material/Add';
import BlockOutlined from '@mui/icons-material/BlockOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import EditOutlined from '@mui/icons-material/EditOutlined';
import MapOutlined from '@mui/icons-material/MapOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import LinearProgress from '@mui/material/LinearProgress';
import MuiLink from '@mui/material/Link';
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import type { MRT_ColumnDef } from 'material-react-table';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { DataTable, type FilterDef, type RowAction } from '@/components/data-table/DataTable';
import type { ExportColumn } from '@/components/data-table/export-excel';
import { DetailList } from '@/components/DetailList';
import { DetailSection } from '@/components/DetailSection';
import { EmptyState } from '@/components/feedback/EmptyState';
import { useConfirm } from '@/components/feedback/ConfirmProvider';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { StatusChip } from '@/components/feedback/StatusChip';
import { HistoryTimeline } from '@/components/HistoryTimeline';
import { LinkButton } from '@/components/LinkButton';
import { MoneyText } from '@/components/MoneyText';
import { fileUrl } from '@/lib/files';
import { formatDate, formatDateTime } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import { sumMoney } from '@/lib/site-money';
import { SITE_STATUS_TONE, STAGE_STATUS_TONE } from '@/lib/site-ui';
import { PAYMENT_METHODS, PAYMENT_STATUSES } from '@/lib/sites';
import { t } from '@/lib/strings/en';
import type { ListQuery } from '@/lib/validation/list-query';
import type { HistoryEntry } from '@/server/services/audit.service';
import type { HireRow } from '@/server/services/machine-hire.service';
import type { MachineRow } from '@/server/services/machine.service';
import type { AssignmentRow } from '@/server/services/workforce.service';
import { SiteAttendance } from '@/components/attendance/SiteAttendance';
import { SiteLabour } from '@/components/payroll/SiteLabour';
import { PlanPanel } from '@/components/site-work/PlanPanel';
import { ProgressPanel } from '@/components/site-work/ProgressPanel';
import type { PlanTaskView } from '@/server/services/site-plan.service';
import type { ProgressView } from '@/server/services/site-progress.service';
import { AuditReportButton } from '@/components/sites/AuditReportDialog';
import { SiteCostsCard } from '@/components/sites/SiteCostsCard';
import { SiteExpenses } from '@/components/sites/SiteExpenses';
import type { ExpenseTypeTotal } from '@/server/services/site-expense.service';
import type { SiteCostSummary } from '@/lib/site-costs';
import { SiteMaterials } from '@/components/suppliers/SiteMaterials';
import { SiteWorkers, type AssignableEmployee } from '@/components/attendance/SiteWorkers';
import type { PaymentRow, SiteDetail } from '@/server/services/site.service';
import { deleteSiteAction, deleteVariationAction, listSitePaymentsAction } from '../actions';
import {
  PaymentPlanDialog,
  RecordPaymentDialog,
  VariationDialog,
  VoidPaymentDialog,
} from './SiteDialogs';
import { SiteMachineHires } from './SiteMachineHires';
import { SiteMachines } from './SiteMachines';

const S = t.sites;
type TabKey =
  | 'overview'
  | 'workers'
  | 'attendance'
  | 'labour'
  | 'materials'
  | 'plan'
  | 'workPlan'
  | 'progress'
  | 'payments'
  | 'extra'
  | 'expenses'
  | 'history';

function Stat({
  label,
  value,
  sub,
  color,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  color?: string;
}) {
  return (
    <Box sx={{ p: 2.5, bgcolor: 'background.paper' }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography sx={{ fontSize: '1.35rem', fontWeight: 500, mt: 0.75, color }}>
        {value}
      </Typography>
      {sub ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
          {sub}
        </Typography>
      ) : null}
    </Box>
  );
}

function MoneySummary({ site }: { site: SiteDetail }) {
  const m = site.totals;
  return (
    <Card>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' },
          gap: '1px',
          bgcolor: 'divider',
        }}
      >
        <Stat
          label={S.money.totalDue}
          value={<MoneyText value={m.totalDue} />}
          sub={
            Number(m.variations) > 0 ? (
              <>
                {S.money.contract} <MoneyText value={m.contractValue} /> + {S.money.extra}{' '}
                <MoneyText value={m.variations} />
              </>
            ) : (
              S.money.contract
            )
          }
        />
        <Stat
          label={S.money.received}
          value={<MoneyText value={m.received} />}
          sub={S.money.receivedOf(m.receivedPercent)}
          color="success.dark"
        />
        <Stat
          label={S.money.outstanding}
          value={<MoneyText value={m.outstanding} />}
          color={Number(m.outstanding) > 0 ? 'warning.dark' : 'success.dark'}
        />
        <Stat
          label={S.money.budget}
          value={m.budget ? <MoneyText value={m.budget} /> : '—'}
          sub={m.budget ? undefined : S.money.noBudget}
        />
      </Box>
      <LinearProgress
        variant="determinate"
        value={m.receivedPercent}
        color="success"
        aria-label={S.money.receivedOf(m.receivedPercent)}
        sx={{ height: 6, bgcolor: 'grey50' }}
      />
    </Card>
  );
}

function PlanTable({ site }: { site: SiteDetail }) {
  return (
    <TableContainer>
      <Table
        size="small"
        sx={{
          '& th': { bgcolor: 'tableHead', fontWeight: 500, whiteSpace: 'nowrap' },
          '& td, & th': { py: 1.25 },
        }}
      >
        <TableHead>
          <TableRow>
            <TableCell>{S.plan.stage}</TableCell>
            <TableCell align="right">{S.plan.amount}</TableCell>
            <TableCell>{S.plan.dueDate}</TableCell>
            <TableCell align="right">{S.plan.paid}</TableCell>
            <TableCell align="right">{S.plan.balance}</TableCell>
            <TableCell>{S.plan.status}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {site.stages.map((s) => (
            <TableRow key={s.id}>
              <TableCell sx={{ minWidth: 180 }}>
                <Typography variant="body1" sx={{ fontWeight: 500, whiteSpace: 'nowrap' }}>
                  {s.name}
                  {s.basis === 'PERCENT' ? (
                    <Typography component="span" variant="body2" color="text.secondary">
                      {' '}
                      · {Number(s.percent)}%
                    </Typography>
                  ) : null}
                </Typography>
                {s.milestone ? (
                  <Typography variant="body2" color="text.secondary">
                    {s.milestone}
                  </Typography>
                ) : null}
              </TableCell>
              <TableCell align="right">
                <MoneyText value={s.amount} />
              </TableCell>
              <TableCell>{formatDate(s.dueDate) || '—'}</TableCell>
              <TableCell align="right">
                <MoneyText value={s.paid} />
              </TableCell>
              <TableCell align="right">
                <MoneyText value={s.balance} />
              </TableCell>
              <TableCell>
                <StatusChip
                  label={S.plan.stageStatuses[s.status]}
                  tone={STAGE_STATUS_TONE[s.status]}
                />
              </TableCell>
            </TableRow>
          ))}
          <TableRow sx={{ '& td': { fontWeight: 600, borderBottom: 0 } }}>
            <TableCell>{S.plan.total}</TableCell>
            <TableCell align="right">
              <MoneyText value={site.contractValue} />
            </TableCell>
            <TableCell />
            <TableCell align="right">
              <MoneyText value={sumMoney(site.stages.map((s) => s.paid))} />
            </TableCell>
            <TableCell align="right">
              <MoneyText value={sumMoney(site.stages.map((s) => s.balance))} />
            </TableCell>
            <TableCell />
          </TableRow>
        </TableBody>
      </Table>
    </TableContainer>
  );
}

const PAYMENT_FILTERS: FilterDef[] = [
  { id: 'date', label: S.payments.date, kind: 'dateRange' },
  {
    id: 'method',
    label: S.payments.method,
    options: PAYMENT_METHODS.map((m) => ({ value: m, label: S.payments.methods[m] })),
  },
  {
    id: 'status',
    label: S.payments.status,
    options: PAYMENT_STATUSES.map((m) => ({ value: m, label: S.payments.statuses[m] })),
  },
];

const paymentExport: ExportColumn<PaymentRow>[] = [
  { header: S.payments.receiptNo, value: (p) => p.receiptNo, width: 12 },
  { header: S.payments.date, value: (p) => formatDate(p.paymentDate), width: 12 },
  { header: S.payments.amount, value: (p) => Number(p.amount), width: 14 },
  { header: S.payments.method, value: (p) => S.payments.methods[p.method], width: 14 },
  { header: S.payments.for, value: (p) => p.forLabel, width: 26 },
  { header: S.payments.referenceNo, value: (p) => p.referenceNo, width: 16 },
  { header: S.payments.chequeNo, value: (p) => p.chequeNo, width: 12 },
  { header: S.payments.chequeBank, value: (p) => p.chequeBank, width: 14 },
  { header: S.payments.status, value: (p) => S.payments.statuses[p.status], width: 10 },
  { header: S.payments.voidReason, value: (p) => p.voidReason, width: 26 },
  { header: S.payments.recordedBy, value: (p) => p.recordedByName, width: 18 },
  { header: S.payments.notes, value: (p) => p.notes, width: 26 },
];

function PaymentsTab({
  site,
  reloadKey,
  onVoid,
}: {
  site: SiteDetail;
  reloadKey: number;
  onVoid: (p: PaymentRow) => void;
}) {
  const fetchPage = useCallback(
    (q: ListQuery) => listSitePaymentsAction({ ...q, siteId: site.id }),
    [site.id],
  );
  const columns = useMemo<MRT_ColumnDef<PaymentRow>[]>(
    () => [
      {
        accessorKey: 'receiptNo',
        header: S.payments.receiptNo,
        Cell: ({ row: { original: p } }) => (
          <Box>
            <Typography
              variant="body1"
              sx={{
                fontWeight: 500,
                textDecoration: p.status === 'VOIDED' ? 'line-through' : undefined,
              }}
            >
              {p.receiptNo}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {formatDate(p.paymentDate)}
            </Typography>
          </Box>
        ),
      },
      {
        accessorKey: 'amount',
        header: S.payments.amount,
        muiTableBodyCellProps: { align: 'right' },
        muiTableHeadCellProps: { align: 'right' },
        Cell: ({ row: { original: p } }) => (
          <MoneyText value={p.amount} strike={p.status === 'VOIDED'} />
        ),
      },
      {
        accessorKey: 'method',
        header: S.payments.method,
        Cell: ({ row: { original: p } }) => (
          <Box>
            <Typography variant="body1">{S.payments.methods[p.method]}</Typography>
            <Typography variant="body2" color="text.secondary" noWrap>
              {p.method === 'CHEQUE'
                ? `${p.chequeNo} · ${p.chequeBank} · ${formatDate(p.chequeDate)}`
                : (p.referenceNo ?? '')}
            </Typography>
          </Box>
        ),
      },
      {
        accessorKey: 'forLabel',
        header: S.payments.for,
        enableSorting: false,
        minSize: 240,
        muiTableBodyCellProps: { sx: { minWidth: 240 } },
        Cell: ({ row: { original: p } }) => (
          <Box sx={{ maxWidth: 320 }}>
            <Typography variant="body1" noWrap>
              {p.forLabel ?? '—'}
            </Typography>
            {p.status === 'VOIDED' ? (
              <Typography variant="body2" color="error.main">
                {S.payments.voidedBy(
                  p.voidedByName ?? '',
                  formatDateTime(p.voidedAt),
                  p.voidReason ?? '',
                )}
              </Typography>
            ) : p.notes ? (
              <Typography variant="body2" color="text.secondary" noWrap>
                {p.notes}
              </Typography>
            ) : null}
          </Box>
        ),
      },
      {
        accessorKey: 'recordedByName',
        header: S.payments.recordedBy,
        enableSorting: false,
        Cell: ({ row }) => row.original.recordedByName ?? '—',
      },
      {
        accessorKey: 'status',
        header: S.payments.status,
        Cell: ({ row: { original: p } }) => (
          <StatusChip
            label={S.payments.statuses[p.status]}
            tone={p.status === 'VOIDED' ? 'error' : 'success'}
          />
        ),
      },
    ],
    [],
  );
  const rowActions = (p: PaymentRow): RowAction[] => [
    ...(p.slipFileId
      ? [
          {
            label: S.payments.viewSlip,
            icon: <ReceiptLongOutlined />,
            onClick: () => window.open(fileUrl(p.slipFileId!), '_blank', 'noopener'),
          },
        ]
      : []),
    ...(p.status === 'RECORDED'
      ? [
          {
            label: S.payments.void,
            icon: <BlockOutlined />,
            onClick: () => onVoid(p),
            danger: true,
          },
        ]
      : []),
  ];
  return (
    <DataTable<PaymentRow>
      mobileRow={(p) => ({
        name: p.receiptNo,
        title: p.receiptNo,
        lines: [
          `${formatDate(p.paymentDate)} · ${S.payments.methods[p.method]}`,
          p.method === 'CHEQUE'
            ? `${p.chequeNo} · ${p.chequeBank} · ${formatDate(p.chequeDate)}`
            : p.referenceNo,
          p.forLabel,
        ],
        value: <MoneyText value={p.amount} strike={p.status === 'VOIDED'} />,
        status: (
          <StatusChip
            label={S.payments.statuses[p.status]}
            tone={p.status === 'VOIDED' ? 'error' : 'success'}
          />
        ),
        extra:
          p.status === 'VOIDED' ? (
            <Typography variant="body2" color="error.main">
              {S.payments.voidedBy(
                p.voidedByName ?? '',
                formatDateTime(p.voidedAt),
                p.voidReason ?? '',
              )}
            </Typography>
          ) : p.notes ? (
            <Typography variant="body2" color="text.secondary">
              {p.notes}
            </Typography>
          ) : null,
      })}
      columns={columns}
      fetchPage={fetchPage}
      getRowId={(p) => p.id}
      reloadKey={reloadKey}
      filters={PAYMENT_FILTERS}
      exportColumns={paymentExport}
      exportFileName={`${site.siteNo}-payments`}
      rowActions={rowActions}
      hiddenColumns={['recordedByName']}
    />
  );
}

const historyLabel = (field: string) =>
  S.history[field] ??
  t.workforce.history[field] ??
  t.siteExpenses.history[field] ??
  (S.fields as Record<string, string>)[field] ??
  (field === 'addressLine' ? S.fields.address : field);
const historyValue = (field: string, v: unknown): string | undefined => {
  if (field === 'status' && typeof v === 'string' && v in S.statuses)
    return S.statuses[v as keyof typeof S.statuses];
  if ((field === 'contractValue' || field === 'budget') && typeof v === 'string')
    return formatLkr(v);
  return undefined;
};

export function SiteDetailView({
  site,
  history,
  machines,
  assignments,
  employees,
  costs,
  hires,
  planTasks,
  progress,
  expenseTotals,
  expenseTypeOptions,
  today,
}: {
  site: SiteDetail;
  history: HistoryEntry[];
  machines: MachineRow[];
  assignments: AssignmentRow[];
  employees: AssignableEmployee[];
  costs: SiteCostSummary;
  hires: HireRow[];
  planTasks: PlanTaskView[];
  progress: ProgressView[];
  expenseTotals: ExpenseTypeTotal[];
  expenseTypeOptions: { value: string; label: string }[];
  /** The Colombo date, from the server. */
  today: string;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const notify = useNotify();
  const [tab, setTab] = useState<TabKey>('overview');
  const [dialog, setDialog] = useState<
    | null
    | { kind: 'plan' }
    | { kind: 'pay' }
    | { kind: 'extra' }
    | { kind: 'void'; payment: PaymentRow }
  >(null);
  const [paymentsKey, setPaymentsKey] = useState(0);

  const saved = () => {
    setDialog(null);
    setPaymentsKey((k) => k + 1);
    router.refresh();
  };

  const removeSite = async () => {
    const ok = await confirm({
      title: S.deleteTitle,
      heading: S.deleteHeading(site.name),
      body: S.deleteBody,
      confirmLabel: t.common.delete,
      destructive: true,
    });
    if (!ok) return;
    const res = await deleteSiteAction({ id: site.id });
    if (!res.ok) return notify.error(res.error);
    notify.success(S.deleted);
    router.push('/sites');
    router.refresh();
  };

  const removeVariation = async (id: string, description: string) => {
    const ok = await confirm({
      title: S.extra.removeTitle,
      heading: S.extra.removeHeading(description),
      body: S.extra.removeBody,
      confirmLabel: t.common.remove,
      destructive: true,
    });
    if (!ok) return;
    const res = await deleteVariationAction({ id });
    if (!res.ok) return notify.error(res.error);
    notify.success(S.extra.removed);
    router.refresh();
  };

  const canPay = Number(site.totals.outstanding) > 0;
  const payButton = (
    <Button
      variant="contained"
      startIcon={<Add />}
      onClick={() => setDialog({ kind: 'pay' })}
      disabled={!canPay}
    >
      {S.payments.record}
    </Button>
  );

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Card>
        <Box sx={{ p: 2.5, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
          <Box sx={{ flex: '1 1 320px', minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography variant="h4" component="h1">
                {site.name}
              </Typography>
              <Chip
                size="small"
                variant="outlined"
                label={site.siteNo}
                sx={{ borderColor: 'divider', fontWeight: 600 }}
              />
              <StatusChip label={S.statuses[site.status]} tone={SITE_STATUS_TONE[site.status]} />
            </Box>
            <Typography color="text.secondary" sx={{ mt: 0.5 }}>
              <MuiLink component={Link} href={`/clients/${site.client.id}`} underline="hover">
                {site.client.name}
              </MuiLink>{' '}
              · {site.workTypeName} · {site.contractTypeName} · {site.city}, {site.district}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {site.mapUrl ? (
              <Button
                variant="outlined"
                startIcon={<MapOutlined />}
                href={site.mapUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {S.openMap}
              </Button>
            ) : null}
            <AuditReportButton siteId={site.id} siteNo={site.siteNo} />
            <Button
              variant="outlined"
              color="error"
              startIcon={<DeleteOutline />}
              onClick={() => void removeSite()}
            >
              {t.common.delete}
            </Button>
            <LinkButton
              href={`/sites/${site.id}/edit`}
              variant="contained"
              startIcon={<EditOutlined />}
            >
              {t.common.edit}
            </LinkButton>
          </Box>
        </Box>
        <Divider />
        <Tabs
          value={tab}
          onChange={(_e, v: TabKey) => setTab(v)}
          variant="scrollable"
          allowScrollButtonsMobile
          sx={{ px: 2 }}
        >
          <Tab value="overview" label={S.tabs.overview} />
          <Tab
            value="workers"
            label={`${t.workforce.workers.tab} (${assignments.filter((a) => a.phase !== 'past').length})`}
          />
          <Tab value="attendance" label={t.workforce.sheet.tab} />
          <Tab value="labour" label={t.payroll.site.tab} />
          <Tab value="materials" label={t.siteMaterials.tab} />
          <Tab value="workPlan" label={`${S.tabs.workPlan} (${planTasks.length})`} />
          <Tab value="progress" label={`${S.tabs.progress} (${progress.length})`} />
          <Tab value="plan" label={S.tabs.plan} />
          <Tab value="payments" label={S.tabs.payments} />
          <Tab value="extra" label={`${S.tabs.extra} (${site.variations.length})`} />
          <Tab value="expenses" label={t.siteExpenses.tab} />
          <Tab value="history" label={`${S.tabs.history} (${history.length})`} />
        </Tabs>
      </Card>

      {tab === 'overview' ? (
        <>
          <MoneySummary site={site} />
          <SiteCostsCard
            site={{
              id: site.id,
              siteNo: site.siteNo,
              name: site.name,
              clientName: site.client.name,
            }}
            costs={costs}
            expenseTotals={expenseTotals}
          />
          <Box
            sx={{
              display: 'grid',
              gap: 2.5,
              gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
              alignItems: 'start',
            }}
          >
            <DetailSection title={S.sections.project}>
              <DetailList
                items={[
                  {
                    label: S.fields.client,
                    value: `${site.client.name} (${site.client.clientNo})`,
                  },
                  { label: S.fields.workType, value: site.workTypeName },
                  { label: S.fields.contractType, value: site.contractTypeName },
                  {
                    label: S.fields.materials,
                    value: site.includesMaterials
                      ? t.contractTypes.flag.yes
                      : t.contractTypes.flag.no,
                  },
                  {
                    label: S.fields.supervisor,
                    value: site.supervisor ? (
                      <MuiLink
                        component={Link}
                        href={`/employees/${site.supervisor.id}`}
                        underline="hover"
                      >
                        {site.supervisor.name} ({site.supervisor.employeeNo})
                      </MuiLink>
                    ) : null,
                  },
                  { label: S.fields.status, value: S.statuses[site.status] },
                ]}
              />
            </DetailSection>
            <DetailSection title={S.sections.dates}>
              <DetailList
                items={[
                  { label: S.fields.startDate, value: formatDate(site.startDate) },
                  { label: S.fields.expectedEndDate, value: formatDate(site.expectedEndDate) },
                  { label: S.fields.actualEndDate, value: formatDate(site.actualEndDate) },
                ]}
              />
            </DetailSection>
            <DetailSection title={S.sections.location}>
              <DetailList
                items={[
                  { label: S.fields.address, value: site.addressLine },
                  { label: S.fields.city, value: site.city },
                  { label: S.fields.district, value: site.district },
                  { label: S.fields.province, value: site.province },
                ]}
              />
            </DetailSection>
            <DetailSection title={S.sections.description}>
              <Typography
                sx={{ whiteSpace: 'pre-wrap' }}
                color={site.description ? 'text.primary' : 'text.secondary'}
              >
                {site.description || '—'}
              </Typography>
              {site.photoFileIds.length ? (
                <Box
                  sx={{
                    mt: 2,
                    display: 'grid',
                    gap: 1,
                    gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))',
                  }}
                >
                  {site.photoFileIds.map((id, i) => (
                    <Box
                      key={id}
                      component="a"
                      href={fileUrl(id)}
                      target="_blank"
                      rel="noopener"
                      aria-label={`${S.fields.photos} ${i + 1}`}
                      sx={{
                        aspectRatio: '4 / 3',
                        borderRadius: 2,
                        overflow: 'hidden',
                        border: 1,
                        borderColor: 'divider',
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- private, auth-checked file */}
                      <img
                        loading="lazy"
                        decoding="async"
                        src={fileUrl(id)}
                        alt=""
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          display: 'block',
                        }}
                      />
                    </Box>
                  ))}
                </Box>
              ) : null}
            </DetailSection>
          </Box>
          <SiteMachines machines={machines} />
          <SiteMachineHires
            siteId={site.id}
            hires={hires}
            canRecord={site.status !== 'CANCELLED'}
          />
        </>
      ) : null}

      {tab === 'workers' ? (
        <SiteWorkers
          siteId={site.id}
          assignments={assignments}
          employees={employees}
          canAssign={
            site.status === 'NOT_STARTED' ||
            site.status === 'IN_PROGRESS' ||
            site.status === 'ON_HOLD'
          }
        />
      ) : null}

      {tab === 'attendance' ? <SiteAttendance siteId={site.id} siteNo={site.siteNo} /> : null}
      {tab === 'labour' ? <SiteLabour siteId={site.id} /> : null}
      {tab === 'materials' ? (
        <SiteMaterials siteId={site.id} canRecord={site.status !== 'CANCELLED'} />
      ) : null}

      {tab === 'workPlan' ? (
        <PlanPanel
          siteId={site.id}
          siteStart={site.startDate}
          siteEnd={site.expectedEndDate}
          today={today}
          tasks={planTasks}
          canEdit
        />
      ) : null}

      {tab === 'progress' ? (
        <ProgressPanel siteId={site.id} today={today} records={progress} canDelete />
      ) : null}

      {tab === 'plan' ? (
        <>
          <MoneySummary site={site} />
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
                  {S.plan.title}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {S.plan.subtitle}
                </Typography>
              </Box>
              <Button
                variant="outlined"
                startIcon={<EditOutlined />}
                onClick={() => setDialog({ kind: 'plan' })}
              >
                {site.stages.length ? S.plan.edit : S.plan.create}
              </Button>
              {payButton}
            </Box>
            {site.stages.length ? <PlanTable site={site} /> : <EmptyState title={S.plan.empty} />}
          </Card>
        </>
      ) : null}

      {tab === 'payments' ? (
        <>
          <MoneySummary site={site} />
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 2,
              flexWrap: 'wrap',
            }}
          >
            <Typography variant="h5" component="h2">
              {S.payments.title}
            </Typography>
            {payButton}
          </Box>
          {!canPay ? <Alert severity="success">{S.payments.nothingDue}</Alert> : null}
          <PaymentsTab
            site={site}
            reloadKey={paymentsKey}
            onVoid={(payment) => setDialog({ kind: 'void', payment })}
          />
        </>
      ) : null}

      {tab === 'extra' ? (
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
                {S.extra.title}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {S.extra.subtitle}
              </Typography>
            </Box>
            <Button
              variant="contained"
              startIcon={<Add />}
              onClick={() => setDialog({ kind: 'extra' })}
            >
              {S.extra.add}
            </Button>
          </Box>
          {site.variations.length ? (
            <TableContainer>
              <Table
                size="small"
                sx={{
                  '& th': { bgcolor: 'tableHead', fontWeight: 500 },
                  '& td, & th': { py: 1.25 },
                }}
              >
                <TableHead>
                  <TableRow>
                    <TableCell>{S.extra.date}</TableCell>
                    <TableCell>{S.extra.description}</TableCell>
                    <TableCell align="right">{S.extra.amount}</TableCell>
                    <TableCell align="right">{S.extra.paid}</TableCell>
                    <TableCell>{S.extra.addedBy}</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {site.variations.map((v) => (
                    <TableRow key={v.id}>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(v.date)}</TableCell>
                      <TableCell>{v.description}</TableCell>
                      <TableCell align="right">
                        <MoneyText value={v.amount} />
                      </TableCell>
                      <TableCell align="right">
                        <MoneyText value={v.paid} />
                      </TableCell>
                      <TableCell>{v.createdByName ?? '—'}</TableCell>
                      <TableCell align="right">
                        {Number(v.paid) === 0 ? (
                          <Button
                            size="small"
                            color="error"
                            onClick={() => void removeVariation(v.id, v.description)}
                          >
                            {t.common.remove}
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          ) : (
            <EmptyState title={S.extra.empty} />
          )}
        </Card>
      ) : null}

      {tab === 'expenses' ? (
        <SiteExpenses
          siteId={site.id}
          siteNo={site.siteNo}
          totals={expenseTotals}
          typeOptions={expenseTypeOptions}
        />
      ) : null}

      {tab === 'history' ? (
        <DetailSection title={t.history.title}>
          <HistoryTimeline history={history} fieldLabel={historyLabel} formatValue={historyValue} />
        </DetailSection>
      ) : null}

      {dialog?.kind === 'plan' ? (
        <PaymentPlanDialog site={site} onClose={() => setDialog(null)} onSaved={saved} />
      ) : null}
      {dialog?.kind === 'pay' ? (
        <RecordPaymentDialog site={site} onClose={() => setDialog(null)} onSaved={saved} />
      ) : null}
      {dialog?.kind === 'extra' ? (
        <VariationDialog siteId={site.id} onClose={() => setDialog(null)} onSaved={saved} />
      ) : null}
      {dialog?.kind === 'void' ? (
        <VoidPaymentDialog
          payment={dialog.payment}
          onClose={() => setDialog(null)}
          onSaved={saved}
        />
      ) : null}
    </Box>
  );
}
