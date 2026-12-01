'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { markHireReturnedAction } from '@/app/(app)/machine-hires/actions';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FormDialog } from '@/components/form/FormDialog';
import { FormDateField } from '@/components/form/more-fields';
import { colomboToday } from '@/lib/site-plan';
import { t } from '@/lib/strings/en';
import { returnedSchema, type ReturnedInput } from '@/lib/validation/machine-hire';

const R = t.machineHires.returned;

/** The machine is back with its owner: from this date no more days are ticked. */
export function ReturnedDialog({
  hire,
  onClose,
  onSaved,
}: {
  hire: { id: string; hireNo: string; fromDate: string };
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const today = colomboToday();
  const form = useForm<ReturnedInput>({
    resolver: zodResolver(returnedSchema) as unknown as Resolver<ReturnedInput>,
    defaultValues: { id: hire.id, returnedOn: today },
  });
  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const res = await markHireReturnedAction(values);
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(R.saved);
    onSaved();
  });
  return (
    <FormDialog
      open
      title={R.title(hire.hireNo)}
      subtitle={R.subtitle}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={R.button}
      error={error}
    >
      <FormDateField
        control={form.control}
        name="returnedOn"
        label={R.date}
        required
        minDate={hire.fromDate}
        maxDate={today}
      />
    </FormDialog>
  );
}
