'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FileUploadField } from '@/components/form/FileUploadField';
import { FormSelectField, FormTextField } from '@/components/form/fields';
import { FormDialog } from '@/components/form/FormDialog';
import { FormRadioField } from '@/components/form/FormRadioField';
import { FormDateField, FormMoneyField } from '@/components/form/more-fields';
import { formatLkr } from '@/lib/money';
import { PAYMENT_METHODS } from '@/lib/sites';
import { t } from '@/lib/strings/en';
import {
  submitPaymentRequestSchema,
  todayInColombo,
  type SubmitPaymentRequestInput,
} from '@/lib/validation/payment-request';
import type { PortalSite } from '@/server/services/portal.service';
import { submitPaymentRequestAction } from '../../actions';

const P = t.portal;

/** "I have paid": amount, date, how, and the slip. The office checks it and records the payment. */
export function PayRequestDialog({
  site,
  onClose,
  onSent,
}: {
  site: PortalSite;
  onClose: () => void;
  onSent: () => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<SubmitPaymentRequestInput>({
    resolver: zodResolver(
      submitPaymentRequestSchema,
    ) as unknown as Resolver<SubmitPaymentRequestInput>,
    defaultValues: {
      siteId: site.id,
      target: '',
      paymentDate: todayInColombo(),
      amount: '',
      method: 'BANK_TRANSFER',
      referenceNo: '',
      chequeNo: '',
      chequeBank: '',
      chequeDate: '',
      note: '',
      slipFileId: '',
    },
  });
  const { control } = form;
  const method = useWatch({ control, name: 'method' });

  const targets = [
    { value: '', label: P.payForNone },
    ...site.payTargets.map((x) => ({
      value: x.value,
      label: `${x.label} — ${P.payLeft(formatLkr(x.left))}`,
    })),
  ];

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const res = await submitPaymentRequestAction(values);
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(P.paySent);
    onSent();
  });

  return (
    <FormDialog
      open
      title={P.payTitle}
      subtitle={P.paySubtitle(formatLkr(site.totals.outstanding))}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={P.paySend}
      error={error}
    >
      <Typography variant="body2" color="text.secondary">
        {P.payHelp}
      </Typography>
      <FormSelectField
        control={control}
        name="target"
        label={P.payFor}
        helperText={P.payForHelp}
        options={targets}
        onValueChange={(v) => {
          const left = site.payTargets.find((x) => x.value === v)?.left;
          if (left && !form.getValues('amount'))
            form.setValue('amount', left, { shouldDirty: true });
        }}
      />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <FormDateField
          control={control}
          name="paymentDate"
          label={P.payDate}
          required
          maxDate={todayInColombo()}
        />
        <FormMoneyField control={control} name="amount" label={P.payAmount} required />
      </Box>
      <FormRadioField
        control={control}
        name="method"
        label={P.payMethod}
        required
        options={PAYMENT_METHODS.map((m) => ({ value: m, label: t.sites.payments.methods[m] }))}
      />
      {method === 'BANK_TRANSFER' ? (
        <FormTextField control={control} name="referenceNo" label={P.payReference} />
      ) : null}
      {method === 'CHEQUE' ? (
        <Box
          sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' } }}
        >
          <FormTextField
            control={control}
            name="chequeNo"
            label={t.portalAccess.chequeNo}
            required
            inputMode="numeric"
          />
          <FormTextField
            control={control}
            name="chequeBank"
            label={t.portalAccess.chequeBank}
            required
          />
          <FormDateField
            control={control}
            name="chequeDate"
            label={t.portalAccess.chequeDate}
            required
          />
        </Box>
      ) : null}
      <FileUploadField
        control={control}
        name="slipFileId"
        label={P.paySlip}
        purpose="PAYMENT_SLIP"
      />
      <FormTextField control={control} name="note" label={P.payNote} multiline minRows={2} />
    </FormDialog>
  );
}
