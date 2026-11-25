'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import { useEffect, useState } from 'react';
import { useForm, useWatch, type Control, type FieldValues, type Resolver } from 'react-hook-form';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FormTextField } from '@/components/form/fields';
import { FormDialog } from '@/components/form/FormDialog';
import { FormRadioField } from '@/components/form/FormRadioField';
import {
  FormAutocompleteField,
  FormDateField,
  FormMoneyField,
} from '@/components/form/more-fields';
import { formatLkr } from '@/lib/money';
import { PAYMENT_METHODS, type PaymentMethod } from '@/lib/sites';
import { t } from '@/lib/strings/en';
import {
  advanceSchema,
  payAllSchema,
  reasonSchema,
  wagePaymentSchema,
  type AdvanceInput,
  type PayAllInput,
  type ReasonInput,
  type WagePaymentInput,
} from '@/lib/validation/payroll';
import {
  advanceEmployeeOptionsAction,
  giveAdvanceAction,
  payAllRemainingAction,
  recordWagePaymentAction,
} from '@/app/(app)/payroll/actions';
import type { ActionResult } from '@/lib/action-result';

const P = t.payroll;
const D = P.dialogs;
const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });
const METHOD_OPTIONS = PAYMENT_METHODS.map((m) => ({
  value: m,
  label: t.sites.payments.methods[m],
}));

/** Method radios + the reference box that bank transfers and cheques need. */
function MethodFields<T extends FieldValues>({ control }: { control: Control<T> }) {
  const method = useWatch({ control, name: 'method' as never }) as unknown as PaymentMethod;
  return (
    <>
      <FormRadioField
        control={control}
        name={'method' as never}
        label={P.f.method}
        required
        options={METHOD_OPTIONS}
      />
      {method !== 'CASH' ? (
        <FormTextField
          control={control}
          name={'referenceNo' as never}
          label={method === 'CHEQUE' ? P.f.referenceCheque : P.f.referenceBank}
          required
        />
      ) : null}
    </>
  );
}

// ---------- Pay one person ----------

export function WagePaymentDialog({
  line,
  payRunNo,
  onClose,
  onSaved,
}: {
  line: { id: string; employeeName: string; balance: string };
  payRunNo: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<WagePaymentInput>({
    resolver: zodResolver(wagePaymentSchema) as unknown as Resolver<WagePaymentInput>,
    defaultValues: {
      lineId: line.id,
      paymentDate: todayIso(),
      amount: line.balance,
      method: 'CASH',
      referenceNo: '',
      notes: '',
    },
  });
  const onSubmit = form.handleSubmit(async () => {
    setError(null);
    const res = await recordWagePaymentAction(form.getValues());
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(D.paid(res.data.paymentNo));
    onSaved();
  });
  return (
    <FormDialog
      open
      title={D.payTitle(line.employeeName)}
      subtitle={D.paySubtitle(payRunNo, formatLkr(line.balance))}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={D.pay}
      error={error}
    >
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <FormDateField
          control={form.control}
          name="paymentDate"
          label={P.f.date}
          required
          maxDate={todayIso()}
        />
        <FormMoneyField control={form.control} name="amount" label={P.f.amount} required />
      </Box>
      <MethodFields control={form.control} />
      <FormTextField control={form.control} name="notes" label={P.f.notes} />
    </FormDialog>
  );
}

// ---------- Pay everyone ----------

export function PayAllDialog({
  payRunId,
  people,
  total,
  onClose,
  onSaved,
}: {
  payRunId: string;
  people: number;
  total: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<PayAllInput>({
    resolver: zodResolver(payAllSchema) as unknown as Resolver<PayAllInput>,
    defaultValues: { payRunId, paymentDate: todayIso(), method: 'CASH', referenceNo: '' },
  });
  const onSubmit = form.handleSubmit(async () => {
    setError(null);
    const res = await payAllRemainingAction(form.getValues());
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(D.payAllDone(res.data.count, formatLkr(res.data.total)));
    onSaved();
  });
  return (
    <FormDialog
      open
      title={D.payAllTitle}
      subtitle={D.payAllSubtitle(people, formatLkr(total))}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={D.payAll}
      error={error}
    >
      <FormDateField
        control={form.control}
        name="paymentDate"
        label={P.f.date}
        required
        maxDate={todayIso()}
      />
      <MethodFields control={form.control} />
    </FormDialog>
  );
}

// ---------- Advance ----------

export function AdvanceDialog({
  employee,
  onClose,
  onSaved,
}: {
  /** Fixed employee (from their page); otherwise a picker is shown. */
  employee?: { id: string; name: string };
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const [options, setOptions] = useState<{ value: string; label: string; balance: string }[]>([]);
  useEffect(() => {
    advanceEmployeeOptionsAction({}).then((res) => {
      if (res.ok) setOptions(res.data);
      else setError(res.error);
    });
  }, []);
  const form = useForm<AdvanceInput>({
    resolver: zodResolver(advanceSchema) as unknown as Resolver<AdvanceInput>,
    defaultValues: {
      employeeId: employee?.id ?? '',
      date: todayIso(),
      amount: '',
      method: 'CASH',
      referenceNo: '',
      notes: '',
    },
  });
  const chosen = useWatch({ control: form.control, name: 'employeeId' });
  const balance = options.find((o) => o.value === chosen)?.balance;
  const onSubmit = form.handleSubmit(async () => {
    setError(null);
    const res = await giveAdvanceAction(form.getValues());
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(D.advanceSaved(res.data.advanceNo));
    onSaved();
  });
  return (
    <FormDialog
      open
      title={employee ? `${D.advanceTitle} · ${employee.name}` : D.advanceTitle}
      subtitle={D.advanceSubtitle}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={D.advanceSave}
      error={error}
    >
      {employee ? null : (
        <FormAutocompleteField
          control={form.control}
          name="employeeId"
          label={P.f.employee}
          required
          options={options}
        />
      )}
      {balance && balance !== '0.00' ? (
        <Alert severity="info">{D.advanceBalance(formatLkr(balance))}</Alert>
      ) : null}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <FormDateField
          control={form.control}
          name="date"
          label={P.f.date}
          required
          maxDate={todayIso()}
        />
        <FormMoneyField control={form.control} name="amount" label={P.f.amount} required />
      </Box>
      <MethodFields control={form.control} />
      <FormTextField control={form.control} name="notes" label={P.f.notes} />
    </FormDialog>
  );
}

// ---------- Reason (void / cancel) ----------

export function ReasonDialog({
  id,
  title,
  subtitle,
  submitLabel,
  doneMessage,
  action,
  onClose,
  onSaved,
}: {
  id: string;
  title: string;
  subtitle: string;
  submitLabel: string;
  doneMessage: string;
  action: (input: ReasonInput) => Promise<ActionResult<undefined>>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<ReasonInput>({
    resolver: zodResolver(reasonSchema),
    defaultValues: { id, reason: '' },
  });
  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const res = await action(values);
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(doneMessage);
    onSaved();
  });
  return (
    <FormDialog
      open
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={submitLabel}
      submitColor="error"
      error={error}
    >
      <FormTextField
        control={form.control}
        name="reason"
        label={P.f.reason}
        required
        placeholder={D.reasonPh}
        autoFocus
        multiline
        minRows={2}
      />
    </FormDialog>
  );
}
