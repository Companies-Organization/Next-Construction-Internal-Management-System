'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Box from '@mui/material/Box';
import { useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FormTextField } from '@/components/form/fields';
import { FormDialog } from '@/components/form/FormDialog';
import { formatPhone } from '@/lib/phone';
import { t } from '@/lib/strings/en';
import { updateDriverSchema, type UpdateDriverInput } from '@/lib/validation/supplier';
import { addDriverAction, updateDriverAction } from '@/app/(app)/suppliers/actions';
import type { DriverRow } from '@/server/services/supplier.service';

const DR = t.suppliers.drivers;
const NEW_ID = '00000000-0000-4000-8000-000000000000';

export function DriverDialog({
  supplierId,
  driver,
  onClose,
  onSaved,
}: {
  supplierId: string;
  driver: DriverRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<UpdateDriverInput>({
    resolver: zodResolver(updateDriverSchema) as unknown as Resolver<UpdateDriverInput>,
    defaultValues: {
      id: driver?.id ?? NEW_ID,
      name: driver?.name ?? '',
      phone: driver?.phone ? formatPhone(driver.phone) : '',
      vehicleNo: driver?.vehicleNo ?? '',
      notes: driver?.notes ?? '',
      isActive: driver?.isActive ?? true,
    },
  });
  const onSubmit = form.handleSubmit(async () => {
    setError(null);
    const { id, isActive, ...rest } = form.getValues();
    const res = driver
      ? await updateDriverAction({ id, isActive, ...rest })
      : await addDriverAction({ supplierId, ...rest });
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(DR.saved);
    onSaved();
  });
  return (
    <FormDialog
      open
      title={driver ? DR.editTitle : DR.addTitle}
      subtitle={DR.subtitle}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitDisabled={!!driver && !form.formState.isDirty}
      submitLabel={driver ? t.common.save : DR.add}
      error={error}
    >
      <FormTextField
        control={form.control}
        name="name"
        label={DR.name}
        required
        placeholder={DR.namePh}
        autoFocus
      />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <FormTextField
          control={form.control}
          name="phone"
          label={DR.phone}
          placeholder="ex. 077 123 4567"
          inputMode="tel"
        />
        <FormTextField
          control={form.control}
          name="vehicleNo"
          label={DR.vehicleNo}
          placeholder={DR.vehiclePh}
          autoCapitalize="characters"
        />
      </Box>
      <FormTextField control={form.control} name="notes" label={DR.notes} />
    </FormDialog>
  );
}
