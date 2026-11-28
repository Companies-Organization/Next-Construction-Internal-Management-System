'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch, type Control, type Resolver } from 'react-hook-form';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FormTextField } from '@/components/form/fields';
import { FormDialog } from '@/components/form/FormDialog';
import { MultiPhotoField } from '@/components/form/MultiPhotoField';
import { FormDateField } from '@/components/form/more-fields';
import { formatDate } from '@/lib/format';
import { t } from '@/lib/strings/en';
import {
  createProgressSchema,
  MAX_PROGRESS_PHOTOS,
  updateProgressSchema,
  type CreateProgressInput,
} from '@/lib/validation/site-progress';
import type { ProgressView } from '@/server/services/site-progress.service';
import {
  createProgressAction,
  labourCountAction,
  updateProgressAction,
} from '@/app/(app)/site-work/actions';

const P = t.siteProgress;

type Values = CreateProgressInput & { id?: string };

/** Add a day (record = null) or change one. The date of an existing day stays. */
export function ProgressFormDialog({
  siteId,
  record,
  today,
  onClose,
  onSaved,
}: {
  siteId: string;
  record: ProgressView | null;
  today: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  /** Labourers marked in attendance on the chosen day (new records only). */
  const [fromAttendance, setFromAttendance] = useState<number | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(
      record ? updateProgressSchema : createProgressSchema,
    ) as unknown as Resolver<Values>,
    defaultValues: record
      ? {
          id: record.id,
          description: record.description,
          labourerCount: String(record.labourerCount),
          photoFileIds: record.photoFileIds,
        }
      : { siteId, workDate: today, description: '', labourerCount: '', photoFileIds: [] },
  });
  const control = form.control as Control<Values>;
  const workDate = useWatch({ control, name: 'workDate' });
  const { setValue } = form;
  const typed = useRef(false);

  // The starting number comes from attendance; it never overwrites what the person typed.
  useEffect(() => {
    if (record || !workDate) return;
    let alive = true;
    void labourCountAction({ siteId, workDate }).then((res) => {
      if (!alive || !res.ok) return;
      setFromAttendance(res.data);
      if (!typed.current) setValue('labourerCount', String(res.data));
    });
    return () => {
      alive = false;
    };
  }, [record, siteId, workDate, setValue]);

  const onSubmit = form.handleSubmit(async () => {
    setError(null);
    const values = form.getValues();
    // A typed date can pass the picker's own limit: check it here too (the server checks again).
    if (!record && values.workDate > today)
      return form.setError('workDate', { message: P.errors.futureDate });
    const res = record ? await updateProgressAction(values) : await createProgressAction(values);
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(P.savedOk);
    onSaved();
  });

  return (
    <FormDialog
      open
      title={record ? P.editTitle : P.addTitle}
      subtitle={record ? `${P.editSubtitle} (${formatDate(record.workDate)})` : P.addSubtitle}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitDisabled={record ? !form.formState.isDirty : false}
      submitLabel={record ? t.common.save : t.common.create}
      error={error}
    >
      {record ? null : (
        <FormDateField
          control={control}
          name="workDate"
          label={P.fields.workDate}
          required
          maxDate={today}
        />
      )}
      <FormTextField
        control={control}
        name="description"
        label={P.fields.description}
        helperText={P.fields.descriptionHelp}
        required
        placeholder={P.fields.descriptionPh}
        multiline
        minRows={3}
        autoFocus
      />
      <FormTextField
        control={control}
        name="labourerCount"
        label={P.fields.labourers}
        required
        type="number"
        onValueChange={() => {
          typed.current = true;
        }}
        slotProps={{ htmlInput: { min: 0, max: 999, step: 1 } }}
        helperText={
          fromAttendance === null ? undefined : P.fields.labourersFromAttendance(fromAttendance)
        }
      />
      <MultiPhotoField
        control={control}
        name="photoFileIds"
        label={P.fields.photos}
        purpose="PROGRESS_PHOTO"
        max={MAX_PROGRESS_PHOTOS}
      />
    </FormDialog>
  );
}
