'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';
import { useEffect, useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import {
  createExpenseAction,
  expenseFormOptionsAction,
  updateExpenseAction,
  voidExpenseAction,
} from '@/app/(app)/sites/actions';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FileUploadField } from '@/components/form/FileUploadField';
import { FormSelectField, FormTextField } from '@/components/form/fields';
import { FormDialog } from '@/components/form/FormDialog';
import { FormDateField, FormMoneyField } from '@/components/form/more-fields';
import { formatLkr } from '@/lib/money';
import { colomboToday } from '@/lib/site-plan';
import { PAYMENT_METHODS } from '@/lib/sites';
import { t } from '@/lib/strings/en';
import {
  expenseSchema,
  voidExpenseSchema,
  type ExpenseInput,
  type VoidExpenseInput,
} from '@/lib/validation/site-expense';
import type { ExpenseFormOptions, ExpenseRow } from '@/server/services/site-expense.service';

const E = t.siteExpenses;

/** Add a site expense, or edit one that is not voided (the site cannot change). */
export function ExpenseDialog({
  siteId,
  expense,
  onClose,
  onSaved,
}: {
  siteId: string;
  expense?: ExpenseRow;
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const [opts, setOpts] = useState<ExpenseFormOptions | null>(null);
  useEffect(() => {
    expenseFormOptionsAction({ currentTypeId: expense?.typeId ?? null }).then((res) => {
      if (res.ok) setOpts(res.data);
      else setError(res.error);
    });
  }, [expense?.typeId]);

  const form = useForm<ExpenseInput>({
    resolver: zodResolver(expenseSchema) as unknown as Resolver<ExpenseInput>,
    defaultValues: {
      siteId,
      typeId: expense?.typeId ?? '',
      date: expense?.date ?? colomboToday(),
      amount: expense?.amount ?? '',
      method: expense?.method ?? 'CASH',
      referenceNo: expense?.referenceNo ?? '',
      notes: expense?.notes ?? '',
      billFileId: expense?.billFileId ?? null,
    },
  });
  const { control } = form;

  const onSubmit = form.handleSubmit(async () => {
    setError(null);
    const values = form.getValues();
    const res = expense
      ? await updateExpenseAction({ ...values, id: expense.id })
      : await createExpenseAction(values);
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    if (expense) notify.success(E.updated);
    else notify.success(E.saved((res as { data: { expenseNo: string } }).data.expenseNo));
    onSaved();
  });

  return (
    <FormDialog
      open
      title={expense ? E.editTitle(expense.expenseNo) : E.addTitle}
      subtitle={expense ? undefined : E.addSubtitle}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={expense ? t.common.save : E.add}
      error={error}
      maxWidth="sm"
    >
      {!opts ? (
        <Skeleton variant="rounded" height={240} />
      ) : (
        <>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <FormDateField control={control} name="date" label={E.f.date} required />
            <FormSelectField
              control={control}
              name="typeId"
              label={E.f.type}
              required
              options={opts.types}
            />
          </Box>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <FormMoneyField control={control} name="amount" label={E.f.amount} required />
            <FormSelectField
              control={control}
              name="method"
              label={E.f.method}
              required
              options={PAYMENT_METHODS.map((m) => ({ value: m, label: E.methods[m] }))}
            />
          </Box>
          <FormTextField
            control={control}
            name="referenceNo"
            label={E.f.referenceNo}
            helperText={E.f.referenceHelp}
          />
          <FormTextField control={control} name="notes" label={E.f.notes} multiline minRows={2} />
          <FileUploadField
            control={control}
            name="billFileId"
            label={E.f.bill}
            purpose="EXPENSE_BILL"
          />
        </>
      )}
    </FormDialog>
  );
}

/** Void an expense with a reason: it stays listed, marked voided, and stops counting. */
export function VoidExpenseDialog({
  expense,
  onClose,
  onSaved,
}: {
  expense: ExpenseRow;
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<VoidExpenseInput>({
    resolver: zodResolver(voidExpenseSchema),
    defaultValues: { id: expense.id, reason: '' },
  });
  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const res = await voidExpenseAction(values);
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(E.voided);
    onSaved();
  });
  return (
    <FormDialog
      open
      title={E.voidTitle(expense.expenseNo)}
      subtitle={`${formatLkr(expense.amount)} · ${E.voidSubtitle}`}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={E.void}
      submitColor="error"
      error={error}
    >
      <FormTextField
        control={form.control}
        name="reason"
        label={E.voidReason}
        required
        placeholder={E.voidReasonPh}
        autoFocus
        multiline
        minRows={2}
      />
    </FormDialog>
  );
}
