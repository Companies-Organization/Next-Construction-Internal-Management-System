'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Add from '@mui/icons-material/Add';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Skeleton from '@mui/material/Skeleton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import Decimal from 'decimal.js';
import { useEffect, useState } from 'react';
import { useFieldArray, useForm, useWatch, type Resolver } from 'react-hook-form';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FileUploadField } from '@/components/form/FileUploadField';
import { FormSelectField, FormTextField } from '@/components/form/fields';
import { FormDialog } from '@/components/form/FormDialog';
import { FormRadioField } from '@/components/form/FormRadioField';
import {
  FormAutocompleteField,
  FormDateField,
  FormMoneyField,
  FormSwitchField,
} from '@/components/form/more-fields';
import { MoneyText } from '@/components/MoneyText';
import { formatLkr } from '@/lib/money';
import { money } from '@/lib/site-money';
import { PAYMENT_METHODS } from '@/lib/sites';
import { t } from '@/lib/strings/en';
import { deliverySchema, type DeliveryInput } from '@/lib/validation/supplier';
import { createDeliveryAction, deliveryFormOptionsAction } from '@/app/(app)/suppliers/actions';
import type { DeliveryFormOptions } from '@/server/services/supplier.service';

const DL = t.deliveries;
const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });
const num = (v: string | undefined) => {
  try {
    return new Decimal(v && /^\d+(\.\d+)?$/.test(v.trim()) ? v.trim() : 0);
  } catch {
    return new Decimal(0);
  }
};
const EMPTY_LINE = { materialId: '', quantity: '', unitPrice: '' };

/** Record one supplier bill delivered to one site, optionally paid on the spot. */
export function DeliveryDialog({
  supplierId,
  siteId,
  onClose,
  onSaved,
}: {
  /** Pre-filled (and fixed) when opened from a supplier or site page. */
  supplierId?: string;
  siteId?: string;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const [opts, setOpts] = useState<DeliveryFormOptions | null>(null);
  useEffect(() => {
    deliveryFormOptionsAction({}).then((res) => {
      if (res.ok) setOpts(res.data);
      else setError(res.error);
    });
  }, []);

  const form = useForm<DeliveryInput>({
    resolver: zodResolver(deliverySchema) as unknown as Resolver<DeliveryInput>,
    defaultValues: {
      supplierId: supplierId ?? '',
      siteId: siteId ?? '',
      driverId: '',
      deliveryDate: todayIso(),
      billNo: '',
      billFileId: null,
      transportCharge: '',
      notes: '',
      items: [EMPTY_LINE],
      paidNow: false,
      paidAmount: '',
      paidMethod: 'CASH',
      paidReference: '',
    },
  });
  const { control } = form;
  const lines = useFieldArray({ control, name: 'items' });
  const [items, transport, chosenSupplier, paidNow, paidMethod] = useWatch({
    control,
    name: ['items', 'transportCharge', 'supplierId', 'paidNow', 'paidMethod'],
  });

  const unitOf = (materialId: string) => {
    const u = opts?.materials.find((m) => m.value === materialId)?.unit;
    return u ? (t.units[u] ?? u) : '';
  };
  const lineTotal = (i: number) => num(items?.[i]?.quantity).times(num(items?.[i]?.unitPrice));
  const itemsTotal = (items ?? []).reduce((a, _x, i) => a.plus(lineTotal(i)), new Decimal(0));
  const total = money(itemsTotal.plus(num(transport ?? '')));
  const drivers = opts?.suppliers.find((s) => s.value === chosenSupplier)?.drivers ?? [];

  // Most bills paid on the spot are paid in full, so suggest the total (editable).
  useEffect(() => {
    if (paidNow && !form.getValues('paidAmount') && total !== '0.00')
      form.setValue('paidAmount', total);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the switch turns on
  }, [paidNow]);

  const onSubmit = form.handleSubmit(async () => {
    setError(null);
    const res = await createDeliveryAction(form.getValues());
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(
      res.data.paymentNo
        ? DL.savedPaid(res.data.deliveryNo, res.data.paymentNo)
        : DL.saved(res.data.deliveryNo),
    );
    onSaved(res.data.id);
  });

  return (
    <FormDialog
      open
      title={DL.dialogTitle}
      subtitle={DL.dialogSubtitle}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={DL.add}
      error={error}
      maxWidth="md"
      footerInfo={
        <Typography sx={{ fontWeight: 500 }}>
          {DL.f.total}: <MoneyText value={total} />
        </Typography>
      }
    >
      {!opts ? (
        <Skeleton variant="rounded" height={240} />
      ) : (
        <>
          {opts.sites.length === 0 ? <Alert severity="warning">{DL.noSites}</Alert> : null}
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <FormAutocompleteField
              control={control}
              name="supplierId"
              label={DL.f.supplier}
              required
              options={opts.suppliers}
              onValueChange={() => form.setValue('driverId', '')}
            />
            <FormAutocompleteField
              control={control}
              name="siteId"
              label={DL.f.site}
              required
              helperText={DL.siteHelp}
              options={opts.sites}
            />
          </Box>
          <Box
            sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' } }}
          >
            <FormDateField
              control={control}
              name="deliveryDate"
              label={DL.f.date}
              required
              maxDate={todayIso()}
            />
            <FormSelectField
              control={control}
              name="driverId"
              label={DL.f.driver}
              options={[{ value: '', label: DL.noDriver }, ...drivers]}
              disabled={!chosenSupplier}
              slotProps={{ select: { displayEmpty: true } }}
            />
            <FormTextField control={control} name="billNo" label={DL.f.billNo} />
          </Box>

          <Divider />
          <Typography variant="subtitle1" component="h3">
            {DL.f.items}
          </Typography>
          {lines.fields.map((f, i) => (
            <Box
              key={f.id}
              sx={{
                display: 'grid',
                gap: 1.5,
                alignItems: 'start',
                gridTemplateColumns: { xs: '1fr 1fr', sm: '2fr 1fr 1.2fr 1fr auto' },
                pb: { xs: 1.5, sm: 0 },
                borderBottom: { xs: 1, sm: 0 },
                borderColor: 'divider',
              }}
            >
              <Box sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' } }}>
                <FormAutocompleteField
                  control={control}
                  name={`items.${i}.materialId`}
                  label={DL.f.material}
                  required
                  options={opts.materials}
                />
              </Box>
              <FormTextField
                control={control}
                name={`items.${i}.quantity`}
                label={DL.f.quantity}
                required
                inputMode="decimal"
                slotProps={{
                  input: {
                    endAdornment: items?.[i]?.materialId ? (
                      <InputAdornment position="end">{unitOf(items[i]!.materialId)}</InputAdornment>
                    ) : undefined,
                  },
                }}
              />
              <FormMoneyField
                control={control}
                name={`items.${i}.unitPrice`}
                label={DL.f.unitPrice}
                required
              />
              <Box>
                <Typography variant="body2" sx={{ mb: 0.75, fontWeight: 500 }}>
                  {DL.f.amount}
                </Typography>
                <Typography sx={{ py: 1.1 }}>
                  <MoneyText value={money(lineTotal(i))} />
                </Typography>
              </Box>
              <Box sx={{ pt: { xs: 0, sm: 3.5 } }}>
                <Tooltip title={DL.removeLine}>
                  <span>
                    <IconButton
                      aria-label={DL.removeLine}
                      onClick={() => lines.remove(i)}
                      disabled={lines.fields.length === 1}
                    >
                      <DeleteOutline />
                    </IconButton>
                  </span>
                </Tooltip>
              </Box>
            </Box>
          ))}
          {form.formState.errors.items?.message ? (
            <Typography variant="body2" color="error.main">
              {form.formState.errors.items.message}
            </Typography>
          ) : null}
          <Box>
            <Button
              startIcon={<Add />}
              onClick={() => lines.append(EMPTY_LINE)}
              disabled={lines.fields.length >= 50}
            >
              {DL.addLine}
            </Button>
          </Box>

          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <FormMoneyField control={control} name="transportCharge" label={DL.f.transport} />
            <Box>
              <Typography variant="body2" sx={{ mb: 0.75, fontWeight: 500 }}>
                {DL.f.total}
              </Typography>
              <Typography sx={{ py: 1.1, fontWeight: 600 }}>
                {DL.f.itemsTotal} {formatLkr(money(itemsTotal))} + {DL.f.transport.toLowerCase()}{' '}
                {formatLkr(money(num(transport ?? '')))} = {formatLkr(total)}
              </Typography>
            </Box>
          </Box>
          <FileUploadField
            control={control}
            name="billFileId"
            label={DL.f.billFile}
            purpose="SUPPLIER_BILL"
          />
          <FormTextField control={control} name="notes" label={DL.f.notes} />

          <Divider />
          <FormSwitchField
            control={control}
            name="paidNow"
            label={DL.paidNow}
            helperText={DL.paidNowHelp}
          />
          {paidNow ? (
            <>
              <Box
                sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}
              >
                <FormMoneyField
                  control={control}
                  name="paidAmount"
                  label={DL.paidAmount}
                  required
                  placeholder={total}
                />
                {paidMethod !== 'CASH' ? (
                  <FormTextField
                    control={control}
                    name="paidReference"
                    label={
                      paidMethod === 'CHEQUE'
                        ? t.payroll.f.referenceCheque
                        : t.payroll.f.referenceBank
                    }
                    required
                  />
                ) : null}
              </Box>
              <FormRadioField
                control={control}
                name="paidMethod"
                label={t.payroll.f.method}
                required
                options={PAYMENT_METHODS.map((m) => ({
                  value: m,
                  label: t.sites.payments.methods[m],
                }))}
              />
            </>
          ) : null}
        </>
      )}
    </FormDialog>
  );
}
