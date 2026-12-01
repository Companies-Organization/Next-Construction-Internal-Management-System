'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import InputAdornment from '@mui/material/InputAdornment';
import Skeleton from '@mui/material/Skeleton';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Decimal from 'decimal.js';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch, type Resolver } from 'react-hook-form';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FormTextField } from '@/components/form/fields';
import { FormDialog } from '@/components/form/FormDialog';
import { FormRadioField } from '@/components/form/FormRadioField';
import { FormDateField, FormMoneyField } from '@/components/form/more-fields';
import { MoneyText } from '@/components/MoneyText';
import { payTableSx } from '@/components/payroll/ui';
import { formatDate } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import { money } from '@/lib/site-money';
import { PAYMENT_METHODS } from '@/lib/sites';
import { t } from '@/lib/strings/en';
import { allocateOldestFirst } from '@/lib/suppliers';
import { supplierPaymentSchema, type SupplierPaymentInput } from '@/lib/validation/supplier';
import { recordSupplierPaymentAction, unpaidBillsAction } from '@/app/(app)/suppliers/actions';
import type { UnpaidBill } from '@/server/services/supplier.service';

const SP = t.supplierPayments;
const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });
/** The allocation row of a bill: a delivery or a machine hire. */
const billRef = (b: UnpaidBill) => (b.kind === 'HIRE' ? { hireId: b.id } : { deliveryId: b.id });
const num = (v: string | null | undefined) =>
  v && /^\d+(\.\d+)?$/.test(v.trim()) ? new Decimal(v.trim()) : new Decimal(0);

/** Pay a supplier: the amount is split over their open bills, oldest first, and can be adjusted. */
export function SupplierPaymentDialog({
  supplier,
  owed,
  onlyBillId,
  onClose,
  onSaved,
}: {
  supplier: { id: string; name: string };
  owed: string;
  /** Opened from one bill: start with just that bill's balance. */
  onlyBillId?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const [bills, setBills] = useState<UnpaidBill[] | null>(null);
  const form = useForm<SupplierPaymentInput>({
    resolver: zodResolver(supplierPaymentSchema) as unknown as Resolver<SupplierPaymentInput>,
    defaultValues: {
      supplierId: supplier.id,
      paymentDate: todayIso(),
      amount: '',
      method: 'CASH',
      referenceNo: '',
      notes: '',
      allocations: [],
    },
  });
  const { control } = form;
  const [method, allocations, amount] = useWatch({
    control,
    name: ['method', 'allocations', 'amount'],
  });

  useEffect(() => {
    unpaidBillsAction({ supplierId: supplier.id }).then((res) => {
      if (!res.ok) return setError(res.error);
      setBills(res.data);
      const only = res.data.find((b) => b.id === onlyBillId);
      const start = only
        ? only.balance
        : money(res.data.reduce((a, b) => a.plus(b.balance), new Decimal(0)));
      form.setValue('amount', start);
      form.setValue(
        'allocations',
        res.data.map((b) => ({
          ...billRef(b),
          amount: only ? (b.id === only.id ? b.balance : '') : b.balance,
        })),
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once
  }, [supplier.id]);

  /** Re-split the typed amount over the bills, oldest first. */
  const spread = (value: string) => {
    if (!bills) return;
    const parts = allocateOldestFirst(
      num(value).toFixed(2),
      bills.map((b) => b.balance),
    );
    form.setValue(
      'allocations',
      bills.map((b, i) => ({ ...billRef(b), amount: parts[i] === '0.00' ? '' : parts[i]! })),
    );
  };

  const allocated = money(
    (allocations ?? []).reduce((a, x) => a.plus(num(x.amount)), new Decimal(0)),
  );
  const onSubmit = form.handleSubmit(async () => {
    setError(null);
    const res = await recordSupplierPaymentAction(form.getValues());
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(SP.saved(res.data.paymentNo));
    onSaved();
  });
  const allocError = form.formState.errors.allocations;

  return (
    <FormDialog
      open
      title={SP.dialogTitle(supplier.name)}
      subtitle={SP.dialogSubtitle(formatLkr(owed))}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={SP.save}
      submitDisabled={!bills?.length}
      error={error}
      maxWidth="md"
      footerInfo={
        <Typography
          variant="body2"
          color={allocated === money(num(amount)) ? 'text.secondary' : 'warning.dark'}
        >
          {SP.allocated(formatLkr(allocated), formatLkr(money(num(amount))))}
        </Typography>
      }
    >
      {!bills ? (
        <Skeleton variant="rounded" height={200} />
      ) : bills.length === 0 ? (
        <Alert severity="info">{SP.noBills}</Alert>
      ) : (
        <>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <FormDateField
              control={control}
              name="paymentDate"
              label={t.payroll.f.date}
              required
              maxDate={todayIso()}
            />
            <FormMoneyField
              control={control}
              name="amount"
              label={t.payroll.f.amount}
              required
              onValueChange={spread}
            />
          </Box>
          <FormRadioField
            control={control}
            name="method"
            label={t.payroll.f.method}
            required
            options={PAYMENT_METHODS.map((m) => ({ value: m, label: t.sites.payments.methods[m] }))}
          />
          {method !== 'CASH' ? (
            <FormTextField
              control={control}
              name="referenceNo"
              label={method === 'CHEQUE' ? t.payroll.f.referenceCheque : t.payroll.f.referenceBank}
              required
            />
          ) : null}
          <Box>
            <Typography variant="subtitle1" component="h3">
              {SP.bills}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              {SP.billsHelp}
            </Typography>
            <Box sx={{ overflowX: 'auto', border: 1, borderColor: 'divider', borderRadius: 1 }}>
              <Table size="small" sx={payTableSx}>
                <TableHead>
                  <TableRow>
                    <TableCell>{SP.bill}</TableCell>
                    <TableCell>{t.deliveries.f.site}</TableCell>
                    <TableCell align="right">{t.deliveries.f.total}</TableCell>
                    <TableCell align="right">{t.deliveries.f.balance}</TableCell>
                    <TableCell sx={{ minWidth: 160 }}>{SP.pays}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {bills.map((b, i) => (
                    <TableRow key={`${b.kind}:${b.id}`}>
                      <TableCell>
                        <Typography sx={{ fontWeight: 500 }}>{b.no}</Typography>
                        <Typography variant="body2" color="text.secondary">
                          {b.kind === 'HIRE' ? SP.hireFrom(formatDate(b.date)) : formatDate(b.date)}
                          {b.billNo ? ` · ${b.billNo}` : ''}
                        </Typography>
                      </TableCell>
                      <TableCell>{b.siteNo}</TableCell>
                      <TableCell align="right">
                        <MoneyText value={b.total} />
                        {b.kind === 'HIRE' ? (
                          <Typography variant="caption" color="text.secondary" component="div">
                            {SP.soFar}
                          </Typography>
                        ) : null}
                      </TableCell>
                      <TableCell align="right">
                        <MoneyText value={b.balance} />
                      </TableCell>
                      <TableCell>
                        <Controller
                          control={control}
                          name={`allocations.${i}.amount`}
                          render={({ field, fieldState }) => (
                            <TextField
                              size="small"
                              value={field.value ?? ''}
                              onChange={field.onChange}
                              onBlur={field.onBlur}
                              inputRef={field.ref}
                              error={!!fieldState.error}
                              helperText={fieldState.error?.message}
                              inputMode="decimal"
                              slotProps={{
                                input: {
                                  startAdornment: (
                                    <InputAdornment position="start">Rs</InputAdornment>
                                  ),
                                },
                                htmlInput: { 'aria-label': `${SP.pays} ${b.no}` },
                              }}
                            />
                          )}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
            {allocError && 'message' in allocError && allocError.message ? (
              <Typography variant="body2" color="error.main" sx={{ mt: 1 }}>
                {allocError.message}
              </Typography>
            ) : null}
          </Box>
          <FormTextField control={control} name="notes" label={t.payroll.f.notes} />
        </>
      )}
    </FormDialog>
  );
}
