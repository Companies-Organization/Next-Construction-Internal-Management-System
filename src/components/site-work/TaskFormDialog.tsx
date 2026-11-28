'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Box from '@mui/material/Box';
import { useState } from 'react';
import { useForm, type Control, type Resolver } from 'react-hook-form';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FormTextField } from '@/components/form/fields';
import { FormDialog } from '@/components/form/FormDialog';
import { FormDateField } from '@/components/form/more-fields';
import { t } from '@/lib/strings/en';
import {
  planTaskSchema,
  updatePlanTaskSchema,
  type PlanTaskInput,
} from '@/lib/validation/site-plan';
import type { PlanTaskView } from '@/server/services/site-plan.service';
import { createPlanTaskAction, updatePlanTaskAction } from '@/app/(app)/sites/actions';

const P = t.sitePlan;

type Values = PlanTaskInput & { id?: string };

/** Add a task (task = null) or change one. Mounted only while open. */
export function TaskFormDialog({
  siteId,
  task,
  siteStart,
  siteEnd,
  today,
  onClose,
  onSaved,
}: {
  siteId: string;
  task: PlanTaskView | null;
  siteStart: string | null;
  siteEnd: string | null;
  today: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const firstDay = siteStart && siteStart > today ? siteStart : today;
  const form = useForm<Values>({
    resolver: zodResolver(
      task ? updatePlanTaskSchema : planTaskSchema,
    ) as unknown as Resolver<Values>,
    defaultValues: task
      ? {
          id: task.id,
          title: task.title,
          details: task.details ?? '',
          startDate: task.startDate,
          endDate: task.endDate,
          sortOrder: task.sortOrder ? String(task.sortOrder) : '',
        }
      : {
          siteId,
          title: '',
          details: '',
          startDate: firstDay,
          endDate: firstDay,
          sortOrder: '',
        },
  });

  const onSubmit = form.handleSubmit(async () => {
    setError(null);
    const values = form.getValues();
    const res = task ? await updatePlanTaskAction(values) : await createPlanTaskAction(values);
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(P.savedOk);
    onSaved();
  });

  const control = form.control as Control<Values>;
  return (
    <FormDialog
      open
      title={task ? P.editTitle : P.addTitle}
      subtitle={task ? P.editSubtitle : P.addSubtitle}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitDisabled={task ? !form.formState.isDirty : false}
      submitLabel={task ? t.common.save : t.common.create}
      error={error}
    >
      <FormTextField
        control={control}
        name="title"
        label={P.fields.title}
        required
        placeholder={P.fields.titlePh}
        autoFocus
      />
      <FormTextField
        control={control}
        name="details"
        label={P.fields.details}
        placeholder={P.fields.detailsPh}
        multiline
        minRows={2}
      />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <FormDateField
          control={control}
          name="startDate"
          label={P.fields.startDate}
          required
          minDate={siteStart ?? undefined}
          maxDate={siteEnd ?? undefined}
        />
        <FormDateField
          control={control}
          name="endDate"
          label={P.fields.endDate}
          required
          minDate={siteStart ?? undefined}
          maxDate={siteEnd ?? undefined}
        />
      </Box>
      <FormTextField
        control={control}
        name="sortOrder"
        label={P.fields.sortOrder}
        helperText={P.fields.sortOrderHelp}
        type="number"
        slotProps={{ htmlInput: { min: 0, max: 9999, step: 1 } }}
      />
    </FormDialog>
  );
}
