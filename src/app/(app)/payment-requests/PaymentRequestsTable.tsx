'use client';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import DoNotDisturbOnOutlined from '@mui/icons-material/DoNotDisturbOnOutlined';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { zodResolver } from '@hookform/resolvers/zod';
import type { MRT_ColumnDef } from 'material-react-table';
import { useMemo, useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { DataTable, type FilterDef, type RowAction } from '@/components/data-table/DataTable';
import type { ExportColumn } from '@/components/data-table/export-excel';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { StatusChip, type StatusTone } from '@/components/feedback/StatusChip';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FormTextField, FormSelectField } from '@/components/form/fields';
import { FormDialog } from '@/components/form/FormDialog';
import { PageHeader } from '@/components/layout/PageHeader';
import { MoneyText } from '@/components/MoneyText';
import { formatDate, formatDateTime } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import { fileUrl } from '@/lib/files';
import { PAYMENT_REQUEST_STATUSES, type PaymentRequestStatus } from '@/lib/payment-requests';
import { t } from '@/lib/strings/en';
import {
  approvePaymentRequestSchema,
  rejectPaymentRequestSchema,
  type ApprovePaymentRequestInput,
  type RejectPaymentRequestInput,
} from '@/lib/validation/payment-request';
import type { PaymentRequestRow } from '@/server/services/payment-request.service';
import {
  approvePaymentRequestAction,
  listPaymentRequestsAction,
  rejectPaymentRequestAction,
} from './actions';

const S = t.paymentRequests;
const TONE: Record<PaymentRequestStatus, StatusTone> = {
  SUBMITTED: 'warning',
  APPROVED: 'success',
  REJECTED: 'error',
};

const exportColumns: ExportColumn<PaymentRequestRow>[] = [
  { header: S.client, value: (r) => r.clientName, width: 28 },
  { header: S.site, value: (r) => `${r.siteNo} ${r.siteName}`, width: 28 },
  { header: S.amount, value: (r) => r.amount, width: 14 },
  { header: S.date, value: (r) => formatDate(r.paymentDate), width: 12 },
  { header: S.method, value: (r) => t.sites.payments.methods[r.method], width: 14 },
  { header: S.reference, value: (r) => r.referenceNo, width: 18 },
  { header: t.sites.payments.status, value: (r) => S.statuses[r.status], width: 12 },
  { header: S.receipt, value: (r) => r.receiptNo, width: 12 },
];

export function PaymentRequestsTable() {
  const notify = useNotify();
  const [reloadKey, setReloadKey] = useState(0);
  const [approving, setApproving] = useState<PaymentRequestRow | null>(null);
  const [rejecting, setRejecting] = useState<PaymentRequestRow | null>(null);

  const filters = useMemo<FilterDef[]>(
    () => [
      {
        id: 'status',
        label: t.sites.payments.status,
        options: PAYMENT_REQUEST_STATUSES.map((v) => ({ value: v, label: S.statuses[v] })),
      },
    ],
    [],
  );

  const columns = useMemo<MRT_ColumnDef<PaymentRequestRow>[]>(
    () => [
      {
        accessorKey: 'clientName',
        header: S.client,
        Cell: ({ row: { original: r } }) => (
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 500 }} noWrap>
              {r.clientName}
            </Typography>
            <Typography variant="body2" color="text.secondary" noWrap>
              {r.siteNo} · {r.siteName}
            </Typography>
          </Box>
        ),
      },
      {
        accessorKey: 'amount',
        header: S.amount,
        Cell: ({ row: { original: r } }) => (
          <Box>
            <MoneyText value={r.amount} />
            {r.forLabel ? (
              <Typography variant="body2" color="text.secondary">
                {r.forLabel}
              </Typography>
            ) : null}
          </Box>
        ),
      },
      {
        accessorKey: 'paymentDate',
        header: S.date,
        Cell: ({ row: { original: r } }) => (
          <Box>
            <Typography>{formatDate(r.paymentDate)}</Typography>
            <Typography variant="body2" color="text.secondary">
              {t.sites.payments.methods[r.method]}
              {r.referenceNo ? ` · ${r.referenceNo}` : ''}
            </Typography>
          </Box>
        ),
      },
      {
        id: 'slip',
        header: S.slip,
        enableSorting: false,
        Cell: ({ row: { original: r } }) => (
          <Button size="small" href={fileUrl(r.slipFileId)} target="_blank" rel="noopener">
            {S.viewSlip}
          </Button>
        ),
      },
      {
        accessorKey: 'createdAt',
        header: S.sent,
        Cell: ({ row: { original: r } }) => formatDateTime(r.createdAt),
      },
      {
        accessorKey: 'status',
        header: t.sites.payments.status,
        enableSorting: false,
        Cell: ({ row: { original: r } }) => (
          <Box>
            <StatusChip label={S.statuses[r.status]} tone={TONE[r.status]} />
            {r.status === 'APPROVED' && r.receiptNo ? (
              <Typography variant="body2" color="text.secondary">
                {r.receiptNo}
              </Typography>
            ) : null}
            {r.status === 'REJECTED' && r.rejectReason ? (
              <Typography variant="body2" color="text.secondary">
                {S.rejectedBecause(r.rejectReason)}
              </Typography>
            ) : null}
          </Box>
        ),
      },
    ],
    [],
  );

  const rowActions = (r: PaymentRequestRow): RowAction[] =>
    r.status === 'SUBMITTED'
      ? [
          {
            label: S.approve,
            icon: <CheckCircleOutline fontSize="small" />,
            onClick: () => setApproving(r),
          },
          {
            label: S.reject,
            icon: <DoNotDisturbOnOutlined fontSize="small" />,
            onClick: () => setRejecting(r),
            danger: true,
          },
        ]
      : [];

  const done = () => {
    setApproving(null);
    setRejecting(null);
    setReloadKey((k) => k + 1);
  };

  return (
    <>
      <PageHeader hideSubtitleOnPhone title={S.title} subtitle={S.subtitle} />
      <DataTable<PaymentRequestRow>
        mobileRow={(r) => ({
          name: r.clientName,
          title: r.clientName,
          lines: [
            `${r.siteNo} · ${r.siteName}`,
            [formatDate(r.paymentDate), t.sites.payments.methods[r.method], r.referenceNo]
              .filter(Boolean)
              .join(' · '),
            r.forLabel,
            `${S.sent}: ${formatDateTime(r.createdAt)}`,
            r.status === 'APPROVED' ? r.receiptNo : null,
          ],
          value: <MoneyText value={r.amount} />,
          status: <StatusChip label={S.statuses[r.status]} tone={TONE[r.status]} />,
          extra: (
            <>
              {r.status === 'REJECTED' && r.rejectReason ? (
                <Typography variant="body2" color="text.secondary">
                  {S.rejectedBecause(r.rejectReason)}
                </Typography>
              ) : null}
              <Button size="small" href={fileUrl(r.slipFileId)} target="_blank" rel="noopener">
                {S.viewSlip}
              </Button>
            </>
          ),
        })}
        columns={columns}
        fetchPage={listPaymentRequestsAction}
        getRowId={(r) => r.id}
        reloadKey={reloadKey}
        filters={filters}
        exportColumns={exportColumns}
        exportFileName="payment-requests"
        rowActions={rowActions}
        onRowClick={(r) => {
          if (r.status === 'SUBMITTED') setApproving(r);
        }}
      />
      {approving ? (
        <ApproveDialog
          row={approving}
          onClose={() => setApproving(null)}
          onDone={(no) => {
            notify.success(S.approved(no));
            done();
          }}
        />
      ) : null}
      {rejecting ? (
        <RejectDialog
          row={rejecting}
          onClose={() => setRejecting(null)}
          onDone={() => {
            notify.success(S.rejected);
            done();
          }}
        />
      ) : null}
    </>
  );
}

function ApproveDialog({
  row,
  onClose,
  onDone,
}: {
  row: PaymentRequestRow;
  onClose: () => void;
  onDone: (receiptNo: string) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const current = row.stageId
    ? `stage:${row.stageId}`
    : row.variationId
      ? `variation:${row.variationId}`
      : '';
  const form = useForm<ApprovePaymentRequestInput>({
    resolver: zodResolver(
      approvePaymentRequestSchema,
    ) as unknown as Resolver<ApprovePaymentRequestInput>,
    defaultValues: { id: row.id, target: current },
  });
  // The client's own pick is shown even if it has no money left (the check will say so).
  const options = [
    { value: '', label: S.forNone },
    ...row.targets.map((x) => ({
      value: x.value,
      label: `${x.label} — ${t.sites.payments.left(formatLkr(x.left))}`,
    })),
  ];
  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const res = await approvePaymentRequestAction(values);
    if (!res.ok) {
      // The amount is not a field in this dialog, so its reason goes in the dialog's error.
      const general = applyActionErrors(res, form.setError);
      return setError(res.fieldErrors?.amount?.[0] ?? general);
    }
    onDone(res.data.receiptNo);
  });
  return (
    <FormDialog
      open
      title={S.approveTitle}
      subtitle={S.approveSubtitle(formatLkr(row.amount), row.clientName)}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={S.approve}
      error={error}
    >
      <Box sx={{ display: 'grid', gap: 0.5 }}>
        <Typography variant="body2" color="text.secondary">
          {row.siteNo} · {row.siteName}
        </Typography>
        <Typography>
          {formatDate(row.paymentDate)} · {t.sites.payments.methods[row.method]}
          {row.referenceNo ? ` · ${row.referenceNo}` : ''}
        </Typography>
        {row.method === 'CHEQUE' ? (
          <Typography>
            {t.sites.payments.chequeNo}: {row.chequeNo ?? '—'} · {t.sites.payments.chequeBank}:{' '}
            {row.chequeBank ?? '—'} · {t.sites.payments.chequeDate}:{' '}
            {row.chequeDate ? formatDate(row.chequeDate) : '—'}
          </Typography>
        ) : null}
        {row.note ? (
          <Typography>
            {S.note}: {row.note}
          </Typography>
        ) : null}
        {row.forLabel ? (
          <Typography>
            {S.clientPicked}: {row.forLabel}
          </Typography>
        ) : null}
        {row.outstanding ? (
          <Typography variant="body2" color="text.secondary">
            {S.outstandingNow(formatLkr(row.outstanding))}
          </Typography>
        ) : null}
        <Box>
          <Button size="small" href={fileUrl(row.slipFileId)} target="_blank" rel="noopener">
            {S.viewSlip}
          </Button>
        </Box>
      </Box>
      <FormSelectField
        control={form.control}
        name="target"
        label={S.approveFor}
        helperText={S.approveForHelp}
        options={options}
      />
      <Typography variant="body2" color="text.secondary">
        {S.approveHelp}
      </Typography>
    </FormDialog>
  );
}

function RejectDialog({
  row,
  onClose,
  onDone,
}: {
  row: PaymentRequestRow;
  onClose: () => void;
  onDone: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const form = useForm<RejectPaymentRequestInput>({
    resolver: zodResolver(rejectPaymentRequestSchema),
    defaultValues: { id: row.id, reason: '' },
  });
  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const res = await rejectPaymentRequestAction(values);
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    onDone();
  });
  return (
    <FormDialog
      open
      title={S.rejectTitle}
      subtitle={`${formatLkr(row.amount)} · ${row.clientName} · ${S.rejectSubtitle}`}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={S.reject}
      submitColor="error"
      error={error}
    >
      <FormTextField
        control={form.control}
        name="reason"
        label={S.rejectReason}
        placeholder={S.rejectReasonPh}
        required
        autoFocus
        multiline
        minRows={2}
      />
    </FormDialog>
  );
}
