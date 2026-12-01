'use client';
import BlockOutlined from '@mui/icons-material/BlockOutlined';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import EditOutlined from '@mui/icons-material/EditOutlined';
import PaymentsOutlined from '@mui/icons-material/PaymentsOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import UndoOutlined from '@mui/icons-material/UndoOutlined';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import MuiLink from '@mui/material/Link';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, type Resolver } from 'react-hook-form';
import { useConfirm } from '@/components/feedback/ConfirmProvider';
import { EmptyState } from '@/components/feedback/EmptyState';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { StatusChip } from '@/components/feedback/StatusChip';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FormDialog } from '@/components/form/FormDialog';
import { FormMoneyField } from '@/components/form/more-fields';
import { HistoryTimeline } from '@/components/HistoryTimeline';
import { HireDaySheet } from '@/components/machines/HireDaySheet';
import { HIRE_STATE_TONE, hireState, hireStateLabel } from '@/components/machines/hire-ui';
import { MachineHireDialog } from '@/components/machines/MachineHireDialog';
import { ReturnedDialog } from '@/components/machines/ReturnedDialog';
import { MoneyText } from '@/components/MoneyText';
import { ReasonDialog } from '@/components/payroll/PayDialogs';
import { CardTitle, PAYMENT_TONE, payTableSx, Stat, StatStrip } from '@/components/payroll/ui';
import { SupplierPaymentDialog } from '@/components/suppliers/SupplierPaymentDialog';
import { fileUrl } from '@/lib/files';
import { formatDate, formatDateTime } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import { cmpMoney } from '@/lib/site-money';
import { t } from '@/lib/strings/en';
import { finalTotalSchema, type FinalTotalInput } from '@/lib/validation/machine-hire';
import type { HistoryEntry } from '@/server/services/audit.service';
import type { DaySheet, HireDetail } from '@/server/services/machine-hire.service';
import { setHireFinalTotalAction, undoHireReturnedAction, voidHireAction } from '../actions';

const H = t.machineHires;
const historyLabel = (field: string) => H.history[field] ?? field;

type Dialog = 'edit' | 'pay' | 'void' | 'returned' | 'total' | null;

export function MachineHireView({
  hire: h,
  history,
  sheet,
  supplierOwed,
}: {
  hire: HireDetail;
  history: HistoryEntry[];
  sheet: DaySheet | null;
  supplierOwed: string;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const notify = useNotify();
  const [dialog, setDialog] = useState<Dialog>(null);
  const state = hireState(h);
  const recorded = h.status === 'RECORDED';
  const done = () => {
    setDialog(null);
    router.refresh();
  };

  const undoReturned = async () => {
    const ok = await confirm({
      title: H.returned.undoTitle,
      heading: H.returned.undoHeading(h.hireNo),
      body: H.returned.undoBody,
      confirmLabel: H.returned.undo,
    });
    if (!ok) return;
    const res = await undoHireReturnedAction({ id: h.id });
    if (!res.ok) return notify.error(res.error);
    notify.success(H.returned.undone);
    router.refresh();
  };

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Card>
        <Box sx={{ p: 2.5, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
          <Box sx={{ flex: '1 1 320px', minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography variant="h4" component="h1">
                {h.machineDescription}
              </Typography>
              <Chip
                size="small"
                variant="outlined"
                label={h.hireNo}
                sx={{ borderColor: 'divider', fontWeight: 600 }}
              />
              <StatusChip label={hireStateLabel(h)} tone={HIRE_STATE_TONE[state]} />
            </Box>
            <Typography color="text.secondary" sx={{ mt: 0.5 }}>
              <MuiLink component={Link} href={`/suppliers/${h.supplierId}`} underline="hover">
                {h.supplierName}
              </MuiLink>
              {' · '}
              <MuiLink component={Link} href={`/sites/${h.siteId}`} underline="hover">
                {h.siteNo} · {h.siteName}
              </MuiLink>
            </Typography>
            <Typography color="text.secondary" variant="body2" sx={{ mt: 0.25 }}>
              {H.sheet.from(formatDate(h.fromDate))}
              {h.returnedOn ? ` · ${H.returned.on(formatDate(h.returnedOn))}` : ''}
              {h.billNo ? ` · ${H.f.billNo} ${h.billNo}` : ''}
              {h.replaces ? ` · ${H.f.replaces}: ${h.replaces}` : ''}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {h.billFileId ? (
              <Button
                variant="outlined"
                startIcon={<ReceiptLongOutlined />}
                href={fileUrl(h.billFileId)}
                target="_blank"
                rel="noopener noreferrer"
              >
                {H.detail.viewBill}
              </Button>
            ) : null}
            {recorded ? (
              <>
                <Button
                  variant="outlined"
                  color="error"
                  startIcon={<BlockOutlined />}
                  onClick={() => setDialog('void')}
                >
                  {H.void.button}
                </Button>
                {h.editable ? (
                  <Button
                    variant="outlined"
                    startIcon={<EditOutlined />}
                    onClick={() => setDialog('edit')}
                  >
                    {t.common.edit}
                  </Button>
                ) : h.rateType === 'PER_MONTH' ? (
                  <Button variant="outlined" onClick={() => setDialog('total')}>
                    {H.finalTotal.button}
                  </Button>
                ) : null}
                {h.returnedOn ? (
                  <Button
                    variant="outlined"
                    startIcon={<UndoOutlined />}
                    onClick={() => void undoReturned()}
                  >
                    {H.returned.undo}
                  </Button>
                ) : (
                  <Button
                    variant="outlined"
                    startIcon={<CheckCircleOutline />}
                    onClick={() => setDialog('returned')}
                  >
                    {H.returned.button}
                  </Button>
                )}
                {cmpMoney(h.owed, '0') > 0 ? (
                  <Button
                    variant="contained"
                    startIcon={<PaymentsOutlined />}
                    onClick={() => setDialog('pay')}
                  >
                    {H.detail.pay}
                  </Button>
                ) : null}
              </>
            ) : null}
          </Box>
        </Box>
        {!recorded ? (
          <Alert severity="warning" sx={{ borderRadius: 0 }}>
            {H.void.voidedBy(
              h.voidedByName ?? '',
              h.voidedAt ? formatDateTime(h.voidedAt) : '',
              h.voidReason ?? '',
            )}
          </Alert>
        ) : !h.editable ? (
          <Alert severity="info" sx={{ borderRadius: 0 }}>
            {H.detail.editLocked}
          </Alert>
        ) : null}
        <StatStrip columns={5}>
          <Stat
            label={H.rateTypes[h.rateType] ?? h.rateType}
            value={formatLkr(h.totalOverride ?? h.rate)}
            hint={h.totalOverride ? H.f.override : (H.rateLabels[h.rateType] ?? '')}
          />
          <Stat label={H.f.daysUsed} value={String(h.daysUsed)} />
          <Stat label={H.f.costSoFar} value={formatLkr(h.charge)} />
          <Stat label={H.f.paid} value={formatLkr(h.paid)} color="success.dark" />
          <Stat
            label={H.f.owed}
            value={formatLkr(h.owed)}
            color={cmpMoney(h.owed, '0') > 0 ? 'warning.dark' : undefined}
          />
        </StatStrip>
      </Card>

      {h.rateType === 'PER_DAY' && recorded && sheet ? (
        <Card>
          <CardTitle title={H.sheet.title} />
          <Box sx={{ p: 2.5 }}>
            <Typography color="text.secondary" sx={{ mb: 1.5 }}>
              {H.sheet.help}
            </Typography>
            <HireDaySheet sheet={sheet} onChanged={() => router.refresh()} />
          </Box>
        </Card>
      ) : null}

      {h.notes ? (
        <Card>
          <Typography sx={{ px: 2.5, py: 1.5 }} color="text.secondary">
            {h.notes}
          </Typography>
        </Card>
      ) : null}

      <Card>
        <CardTitle title={`${H.detail.payments} (${h.payments.length})`} />
        {h.payments.length === 0 ? (
          <EmptyState title={H.detail.noPayments} />
        ) : (
          <TableContainer>
            <Table size="small" sx={payTableSx}>
              <TableHead>
                <TableRow>
                  <TableCell>{t.supplierPayments.payment}</TableCell>
                  <TableCell>{t.payroll.f.date}</TableCell>
                  <TableCell>{t.payroll.f.method}</TableCell>
                  <TableCell align="right">{t.supplierPayments.pays}</TableCell>
                  <TableCell>{t.payroll.f.status}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {h.payments.map((p) => (
                  <TableRow key={p.paymentId} hover>
                    <TableCell sx={{ fontWeight: 500 }}>{p.paymentNo}</TableCell>
                    <TableCell>{formatDate(p.paymentDate)}</TableCell>
                    <TableCell>{t.sites.payments.methods[p.method]}</TableCell>
                    <TableCell align="right">
                      <MoneyText value={p.amount} strike={p.status === 'VOIDED'} />
                    </TableCell>
                    <TableCell>
                      <StatusChip
                        label={t.payroll.paymentStatuses[p.status]}
                        tone={PAYMENT_TONE[p.status]}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      <Card>
        <CardTitle title={H.detail.history} />
        <Box sx={{ p: 2.5 }}>
          <HistoryTimeline history={history} fieldLabel={historyLabel} />
        </Box>
      </Card>

      {dialog === 'edit' ? (
        <MachineHireDialog hire={h} onClose={() => setDialog(null)} onSaved={done} />
      ) : null}
      {dialog === 'pay' ? (
        <SupplierPaymentDialog
          supplier={{ id: h.supplierId, name: h.supplierName }}
          owed={supplierOwed}
          onlyBillId={h.id}
          onClose={() => setDialog(null)}
          onSaved={done}
        />
      ) : null}
      {dialog === 'void' ? (
        <ReasonDialog
          id={h.id}
          title={H.void.title(h.hireNo)}
          subtitle={H.void.subtitle}
          submitLabel={t.payroll.dialogs.void}
          doneMessage={H.void.saved}
          action={voidHireAction}
          onClose={() => setDialog(null)}
          onSaved={done}
        />
      ) : null}
      {dialog === 'returned' ? (
        <ReturnedDialog hire={h} onClose={() => setDialog(null)} onSaved={done} />
      ) : null}
      {dialog === 'total' ? (
        <FinalTotalDialog hire={h} onClose={() => setDialog(null)} onSaved={done} />
      ) : null}
    </Box>
  );
}

function FinalTotalDialog({
  hire,
  onClose,
  onSaved,
}: {
  hire: HireDetail;
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<FinalTotalInput>({
    resolver: zodResolver(finalTotalSchema) as unknown as Resolver<FinalTotalInput>,
    defaultValues: { id: hire.id, totalOverride: hire.totalOverride ?? hire.charge },
  });
  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const res = await setHireFinalTotalAction(values);
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(H.finalTotal.saved);
    onSaved();
  });
  return (
    <FormDialog
      open
      title={H.finalTotal.title(hire.hireNo)}
      subtitle={H.finalTotal.subtitle}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      error={error}
    >
      <FormMoneyField control={form.control} name="totalOverride" label={H.f.total} required />
    </FormDialog>
  );
}
