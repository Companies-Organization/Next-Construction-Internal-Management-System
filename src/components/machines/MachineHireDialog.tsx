'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import Decimal from 'decimal.js';
import { useEffect, useState } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import {
  createHireAction,
  hireFormOptionsAction,
  updateHireAction,
} from '@/app/(app)/machine-hires/actions';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FileUploadField } from '@/components/form/FileUploadField';
import { FormSelectField, FormTextField } from '@/components/form/fields';
import { FormDialog } from '@/components/form/FormDialog';
import {
  FormAutocompleteField,
  FormDateField,
  FormMoneyField,
} from '@/components/form/more-fields';
import { formatLkr } from '@/lib/money';
import { HIRE_RATE_TYPES, daysOnSite, hireCharge } from '@/lib/machine-hire';
import { money } from '@/lib/site-money';
import { colomboToday } from '@/lib/site-plan';
import { t } from '@/lib/strings/en';
import { hireSchema, type HireInput } from '@/lib/validation/machine-hire';
import type { HireDetail, HireFormOptions } from '@/server/services/machine-hire.service';

const H = t.machineHires;
const amount = (v: string | null | undefined): string => {
  const x = (v ?? '').trim();
  return /^\d{1,10}(\.\d{1,2})?$/.test(x) ? money(new Decimal(x)) : '0.00';
};

/** Record a machine hire, or (while nothing is paid) edit one. */
export function MachineHireDialog({
  hire,
  supplierId,
  siteId,
  onClose,
  onSaved,
}: {
  hire?: HireDetail;
  /** Pre-filled when opened from a supplier page. */
  supplierId?: string;
  /** Pre-filled when opened from a site page. */
  siteId?: string;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const [opts, setOpts] = useState<HireFormOptions | null>(null);
  useEffect(() => {
    hireFormOptionsAction({}).then((res) => {
      if (res.ok) setOpts(res.data);
      else setError(res.error);
    });
  }, []);

  const today = colomboToday();
  const form = useForm<HireInput>({
    resolver: zodResolver(hireSchema) as unknown as Resolver<HireInput>,
    defaultValues: {
      supplierId: hire?.supplierId ?? supplierId ?? '',
      siteId: hire?.siteId ?? siteId ?? '',
      replacesMachineId: hire?.replacesMachineId ?? '',
      machineDescription: hire?.machineDescription ?? '',
      fromDate: hire?.fromDate ?? today,
      rateType: hire?.rateType ?? 'PER_DAY',
      rate: hire?.rate ?? '',
      totalOverride: hire?.totalOverride ?? '',
      billNo: hire?.billNo ?? '',
      billFileId: hire?.billFileId ?? null,
      notes: hire?.notes ?? '',
    },
  });
  const { control } = form;
  const [rateType, rate, fromDate, override] = useWatch({
    control,
    name: ['rateType', 'rate', 'fromDate', 'totalOverride'],
  });
  const type = rateType as (typeof HIRE_RATE_TYPES)[number];

  useEffect(() => {
    if (type !== 'PER_MONTH' && form.getValues('totalOverride')) form.setValue('totalOverride', '');
  }, [type, form]);

  const ticked = hire?.days.length ?? 0;
  const worked =
    type === 'PER_DAY' ? 0 : daysOnSite(fromDate || today, hire?.returnedOn ?? null, today);
  const cost = hireCharge(
    {
      rateType: type,
      rate: amount(rate),
      fromDate: fromDate || today,
      returnedOn: hire?.returnedOn ?? null,
      totalOverride: type === 'PER_MONTH' && amount(override) !== '0.00' ? amount(override) : null,
      daysTicked: ticked,
    },
    today,
  );
  const preview =
    type === 'PER_DAY'
      ? ticked
        ? H.costNow(formatLkr(cost), H.days(ticked))
        : H.previewPerDay
      : type === 'FIXED'
        ? H.previewFixed(formatLkr(cost))
        : H.previewMonth(formatLkr(cost), H.days(worked));

  const onSubmit = form.handleSubmit(async () => {
    setError(null);
    const values = form.getValues();
    const res = hire
      ? await updateHireAction({ ...values, id: hire.id })
      : await createHireAction(values);
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    if (hire) {
      notify.success(H.updated);
      onSaved(hire.id);
    } else {
      const created = res as { data: { id: string; hireNo: string } };
      notify.success(H.saved(created.data.hireNo));
      onSaved(created.data.id);
    }
  });

  return (
    <FormDialog
      open
      title={hire ? H.editTitle(hire.hireNo) : H.newTitle}
      subtitle={hire ? undefined : H.newSubtitle}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={hire ? t.common.save : H.add}
      error={error}
      maxWidth="md"
      footerInfo={
        <Typography variant="body2" sx={{ fontWeight: 500, maxWidth: 280 }}>
          {H.f.costSoFar}: {preview}
        </Typography>
      }
    >
      {!opts ? (
        <Skeleton variant="rounded" height={240} />
      ) : (
        <>
          {opts.suppliers.length === 0 ? (
            <Alert severity="warning">{H.errors.supplierInactive}</Alert>
          ) : null}
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            {hire ? (
              <Box>
                <Typography variant="body2" sx={{ mb: 0.75, fontWeight: 500 }}>
                  {H.f.supplier}
                </Typography>
                <Typography sx={{ py: 1.1 }}>{hire.supplierName}</Typography>
              </Box>
            ) : (
              <FormAutocompleteField
                control={control}
                name="supplierId"
                label={H.f.supplier}
                required
                options={opts.suppliers}
              />
            )}
            <FormAutocompleteField
              control={control}
              name="siteId"
              label={H.f.site}
              required
              options={opts.sites}
            />
          </Box>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <FormTextField
              control={control}
              name="machineDescription"
              label={H.f.machine}
              required
              placeholder={H.f.machinePh}
            />
            <FormAutocompleteField
              control={control}
              name="replacesMachineId"
              label={H.f.replaces}
              helperText={H.f.replacesHelp}
              options={opts.machines}
            />
          </Box>
          <Box
            sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' } }}
          >
            <FormDateField control={control} name="fromDate" label={H.f.fromDate} required />
            <FormSelectField
              control={control}
              name="rateType"
              label={H.f.rateType}
              required
              disabled={ticked > 0}
              helperText={H.rateHelp[type]}
              options={HIRE_RATE_TYPES.map((v) => ({ value: v, label: H.rateTypes[v] ?? v }))}
            />
            <FormMoneyField
              control={control}
              name="rate"
              label={H.rateLabels[type] ?? H.f.rate}
              required
            />
          </Box>
          {type === 'PER_MONTH' ? (
            <FormMoneyField
              control={control}
              name="totalOverride"
              label={H.f.override}
              helperText={H.f.overrideHelp}
            />
          ) : null}
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <FormTextField control={control} name="billNo" label={H.f.billNo} />
            <FormTextField control={control} name="notes" label={H.f.notes} />
          </Box>
          <FileUploadField
            control={control}
            name="billFileId"
            label={H.f.billFile}
            purpose="SUPPLIER_BILL"
          />
        </>
      )}
    </FormDialog>
  );
}
