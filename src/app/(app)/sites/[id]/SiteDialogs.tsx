'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Add from '@mui/icons-material/Add';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { useFieldArray, useForm, useWatch, type Resolver } from 'react-hook-form';
import { StatusChip } from '@/components/feedback/StatusChip';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FileUploadField } from '@/components/form/FileUploadField';
import { FormSelectField, FormTextField } from '@/components/form/fields';
import { FormDialog } from '@/components/form/FormDialog';
import { FormRadioField } from '@/components/form/FormRadioField';
import { FormDateField, FormMoneyField } from '@/components/form/more-fields';
import { formatLkr } from '@/lib/money';
import { cmpMoney, resolvePlan, subMoney } from '@/lib/site-money';
import { PAYMENT_METHODS, STAGE_BASES } from '@/lib/sites';
import { t } from '@/lib/strings/en';
import {
  paymentPlanSchema,
  paymentSchema,
  variationSchema,
  voidPaymentSchema,
  type PaymentInput,
  type PaymentPlanInput,
  type VariationInput,
  type VoidPaymentInput,
} from '@/lib/validation/site';
import type { PaymentRow, SiteDetail } from '@/server/services/site.service';
import {
  addVariationAction,
  recordPaymentAction,
  savePaymentPlanAction,
  voidPaymentAction,
} from '../actions';

const S = t.sites;
const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });

// ---------- Payment plan ----------

export function PaymentPlanDialog({
  site,
  onClose,
  onSaved,
}: {
  site: SiteDetail;
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const locked = new Set(site.stages.filter((s) => Number(s.paid) > 0).map((s) => s.id));
  const form = useForm<PaymentPlanInput>({
    resolver: zodResolver(paymentPlanSchema) as unknown as Resolver<PaymentPlanInput>,
    defaultValues: {
      siteId: site.id,
      stages: site.stages.length
        ? site.stages.map((s) => ({
            id: s.id,
            name: s.name,
            basis: s.basis,
            percent: s.percent ? String(Number(s.percent)) : '',
            amount: s.basis === 'FIXED' ? s.amount : '',
            dueDate: s.dueDate ?? '',
            milestone: s.milestone ?? '',
          }))
        : [
            {
              id: null,
              name: 'Advance',
              basis: 'PERCENT',
              percent: '',
              amount: '',
              dueDate: '',
              milestone: '',
            },
          ],
    },
  });
  const { control } = form;
  const { fields, append, remove, move } = useFieldArray({ control, name: 'stages' });
  const stages = useWatch({ control, name: 'stages' }) ?? [];

  // Live check while typing (the server checks again on save).
  const typed = stages.map((s) => ({
    basis: s.basis,
    percent: s.percent || '0',
    amount: /^\d+(\.\d{1,2})?$/.test(s.amount ?? '') ? s.amount : '0',
  }));
  const check = resolvePlan(site.contractValue, typed);
  const total = check.ok ? site.contractValue : check.totalAmount;
  const gap = subMoney(site.contractValue, total);
  const summary =
    check.ok || cmpMoney(gap, '0') === 0 ? (
      <StatusChip label={S.plan.matches} tone="success" />
    ) : cmpMoney(gap, '0') > 0 ? (
      <StatusChip label={S.plan.remaining(formatLkr(gap))} tone="warning" />
    ) : (
      <StatusChip label={S.plan.over(formatLkr(subMoney('0', gap)))} tone="error" />
    );

  const onSubmit = form.handleSubmit(async () => {
    setError(null);
    const res = await savePaymentPlanAction(form.getValues());
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(S.plan.saved);
    onSaved();
  });

  return (
    <FormDialog
      open
      maxWidth="lg"
      title={S.plan.dialogTitle}
      subtitle={S.plan.dialogSubtitle(formatLkr(site.contractValue))}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      error={error}
      footerInfo={summary}
    >
      <Box sx={{ display: 'grid', gap: 1.5 }}>
        {fields.map((f, i) => {
          const basis = stages[i]?.basis ?? 'PERCENT';
          const isLocked = !!f.id && locked.has(f.id as string);
          return (
            <Box
              key={f.id}
              sx={{
                display: 'grid',
                gap: 1.5,
                p: 1.5,
                border: 1,
                borderColor: 'divider',
                borderRadius: 2,
                gridTemplateColumns: { xs: '1fr', md: '1.4fr 1fr 1fr 1fr 1.4fr auto' },
                alignItems: 'start',
              }}
            >
              <FormTextField
                control={control}
                name={`stages.${i}.name`}
                label={`${S.plan.stage} ${i + 1}`}
                required
                placeholder={S.plan.namePh}
              />
              <FormSelectField
                control={control}
                name={`stages.${i}.basis`}
                label={S.plan.basis}
                options={STAGE_BASES.map((b) => ({ value: b, label: S.plan.bases[b] }))}
              />
              {basis === 'PERCENT' ? (
                <FormTextField
                  control={control}
                  name={`stages.${i}.percent`}
                  label={S.plan.percent}
                  required
                  inputMode="decimal"
                  helperText={
                    check.ok ? (
                      <Box component="span" sx={{ whiteSpace: 'nowrap' }}>
                        {formatLkr(check.amounts[i])}
                      </Box>
                    ) : undefined
                  }
                  slotProps={{
                    input: { endAdornment: <Typography color="text.secondary">%</Typography> },
                  }}
                />
              ) : (
                <FormMoneyField
                  control={control}
                  name={`stages.${i}.amount`}
                  label={S.plan.amount}
                  required
                />
              )}
              <FormDateField
                control={control}
                name={`stages.${i}.dueDate`}
                label={S.plan.dueDate}
              />
              <FormTextField
                control={control}
                name={`stages.${i}.milestone`}
                label={S.plan.milestone}
                placeholder={S.plan.milestonePh}
              />
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, pt: { md: 3 } }}>
                <Tooltip title={t.common.moveUp}>
                  <span>
                    <IconButton
                      size="small"
                      disabled={i === 0}
                      onClick={() => move(i, i - 1)}
                      aria-label={`${t.common.moveUp} ${i + 1}`}
                    >
                      <ArrowUpward fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
                <Tooltip title={t.common.moveDown}>
                  <span>
                    <IconButton
                      size="small"
                      disabled={i === fields.length - 1}
                      onClick={() => move(i, i + 1)}
                      aria-label={`${t.common.moveDown} ${i + 1}`}
                    >
                      <ArrowDownward fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
                <Tooltip title={isLocked ? S.plan.locked : t.common.remove}>
                  <span>
                    <IconButton
                      size="small"
                      disabled={isLocked}
                      onClick={() => remove(i)}
                      aria-label={`${t.common.remove} ${i + 1}`}
                    >
                      <DeleteOutline fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
              </Box>
            </Box>
          );
        })}
      </Box>
      <Box>
        <Button
          startIcon={<Add />}
          size="small"
          disabled={fields.length >= 20}
          onClick={() =>
            append({
              id: null,
              name: '',
              basis: 'PERCENT',
              percent: '',
              amount: '',
              dueDate: '',
              milestone: '',
            })
          }
        >
          {S.plan.addStage}
        </Button>
      </Box>
      {!check.ok ? (
        <Typography variant="body2" color="text.secondary">
          {check.message}
        </Typography>
      ) : null}
    </FormDialog>
  );
}

// ---------- Record payment ----------

export function RecordPaymentDialog({
  site,
  onClose,
  onSaved,
}: {
  site: SiteDetail;
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const targets = [
    { value: '', label: S.payments.forNone, left: site.totals.outstanding },
    ...site.stages
      .filter((s) => cmpMoney(s.balance, '0') > 0)
      .map((s) => ({
        value: `stage:${s.id}`,
        label: `${s.name} — ${S.payments.left(formatLkr(s.balance))}`,
        left: s.balance,
      })),
    ...site.variations
      .filter((v) => cmpMoney(subMoney(v.amount, v.paid), '0') > 0)
      .map((v) => {
        const left = subMoney(v.amount, v.paid);
        return {
          value: `variation:${v.id}`,
          label: `${S.tabs.extra}: ${v.description} — ${S.payments.left(formatLkr(left))}`,
          left,
        };
      }),
  ];
  const form = useForm<PaymentInput>({
    resolver: zodResolver(paymentSchema) as unknown as Resolver<PaymentInput>,
    defaultValues: {
      siteId: site.id,
      target: targets[1]?.value ?? '',
      paymentDate: todayIso(),
      // Most payments clear a whole stage, so suggest its balance (editable).
      amount: targets[1]?.left ?? '',
      method: 'BANK_TRANSFER',
      referenceNo: '',
      chequeNo: '',
      chequeBank: '',
      chequeDate: '',
      slipFileId: null,
      notes: '',
    },
  });
  const { control } = form;
  const method = useWatch({ control, name: 'method' });

  const onSubmit = form.handleSubmit(async () => {
    setError(null);
    const res = await recordPaymentAction(form.getValues());
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(S.payments.saved(res.data.receiptNo));
    onSaved();
  });

  return (
    <FormDialog
      open
      title={S.payments.dialogTitle}
      subtitle={S.payments.dialogSubtitle(formatLkr(site.totals.outstanding))}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={S.payments.record}
      error={error}
    >
      <FormSelectField
        control={control}
        name="target"
        label={S.payments.for}
        helperText={S.payments.forHelp}
        options={targets}
        onValueChange={(v) => {
          // Suggest the balance of the chosen stage if no amount was typed yet.
          const left = targets.find((x) => x.value === v)?.left;
          if (left && !form.getValues('amount'))
            form.setValue('amount', left, { shouldDirty: true });
        }}
      />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <FormDateField
          control={control}
          name="paymentDate"
          label={S.payments.date}
          required
          maxDate={todayIso()}
        />
        <FormMoneyField control={control} name="amount" label={S.payments.amount} required />
      </Box>
      <FormRadioField
        control={control}
        name="method"
        label={S.payments.method}
        required
        options={PAYMENT_METHODS.map((m) => ({ value: m, label: S.payments.methods[m] }))}
      />
      {method === 'BANK_TRANSFER' ? (
        <FormTextField control={control} name="referenceNo" label={S.payments.referenceNo} />
      ) : null}
      {method === 'CHEQUE' ? (
        <Box
          sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' } }}
        >
          <FormTextField
            control={control}
            name="chequeNo"
            label={S.payments.chequeNo}
            required
            inputMode="numeric"
          />
          <FormTextField
            control={control}
            name="chequeBank"
            label={S.payments.chequeBank}
            required
          />
          <FormDateField
            control={control}
            name="chequeDate"
            label={S.payments.chequeDate}
            required
          />
        </Box>
      ) : null}
      <FileUploadField
        control={control}
        name="slipFileId"
        label={S.payments.slip}
        purpose="PAYMENT_SLIP"
      />
      <FormTextField
        control={control}
        name="notes"
        label={S.payments.notes}
        multiline
        minRows={2}
      />
    </FormDialog>
  );
}

// ---------- Void payment ----------

export function VoidPaymentDialog({
  payment,
  onClose,
  onSaved,
}: {
  payment: PaymentRow;
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<VoidPaymentInput>({
    resolver: zodResolver(voidPaymentSchema),
    defaultValues: { id: payment.id, reason: '' },
  });
  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const res = await voidPaymentAction(values);
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(S.payments.voided);
    onSaved();
  });
  return (
    <FormDialog
      open
      title={S.payments.voidTitle(payment.receiptNo)}
      subtitle={`${formatLkr(payment.amount)} · ${S.payments.voidSubtitle}`}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={S.payments.void}
      submitColor="error"
      error={error}
    >
      <FormTextField
        control={form.control}
        name="reason"
        label={S.payments.voidReason}
        required
        placeholder={S.payments.voidReasonPh}
        autoFocus
        multiline
        minRows={2}
      />
    </FormDialog>
  );
}

// ---------- Extra work ----------

export function VariationDialog({
  siteId,
  onClose,
  onSaved,
}: {
  siteId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<VariationInput>({
    resolver: zodResolver(variationSchema) as unknown as Resolver<VariationInput>,
    defaultValues: { siteId, date: todayIso(), description: '', amount: '' },
  });
  const onSubmit = form.handleSubmit(async () => {
    setError(null);
    const res = await addVariationAction(form.getValues());
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(S.extra.saved);
    onSaved();
  });
  return (
    <FormDialog
      open
      title={S.extra.dialogTitle}
      subtitle={S.extra.subtitle}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={S.extra.add}
      error={error}
    >
      <FormTextField
        control={form.control}
        name="description"
        label={S.extra.description}
        required
        placeholder={S.extra.descriptionPh}
        autoFocus
      />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <FormDateField control={form.control} name="date" label={S.extra.date} required />
        <FormMoneyField control={form.control} name="amount" label={S.extra.amount} required />
      </Box>
    </FormDialog>
  );
}
