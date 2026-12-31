'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { useSubmitBlocked } from '@/components/form/use-hydrated';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FormSelectField, FormTextField } from '@/components/form/fields';
import { FormRadioField } from '@/components/form/FormRadioField';
import { LocationField } from '@/components/machines/LocationField';
import { FormSection } from '@/components/form/FormSection';
import {
  FormAutocompleteField,
  FormDateField,
  FormMoneyField,
  FormSwitchField,
} from '@/components/form/more-fields';
import { MultiPhotoField } from '@/components/form/MultiPhotoField';
import { METER_UNITS } from '@/lib/machines';
import { t } from '@/lib/strings/en';
import {
  createMachineSchema,
  updateMachineSchema,
  type CreateMachineInput,
  type UpdateMachineInput,
} from '@/lib/validation/machine';
import type { MachineDetail, MachineFormOptions } from '@/server/services/machine.service';
import { createMachineAction, updateMachineAction } from './actions';

const M = t.machines;
const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });

/** Create and edit share these fields; create also has status/location/startDate. */
type FormValues = CreateMachineInput & { id?: string };

function toFormValues(m: MachineDetail | null): FormValues {
  return {
    id: m?.id,
    name: m?.name ?? '',
    categoryId: m?.categoryId ?? '',
    brand: m?.brand ?? '',
    model: m?.model ?? '',
    serialNo: m?.serialNo ?? '',
    registrationNo: m?.registrationNo ?? '',
    purchaseDate: m?.purchaseDate ?? '',
    purchasePrice: m?.purchasePrice ?? '',
    chargeToSite: !!m?.chargeSiteId,
    chargeSiteId: m?.chargeSiteId ?? '',
    purchasedFrom: m?.purchasedFrom ?? '',
    purchaseLocation: m?.purchaseLocation ?? '',
    warrantyUntil: m?.warrantyUntil ?? '',
    meterUnit: m?.meterUnit ?? 'NONE',
    meterReading: m?.meterReading ?? '',
    conditionNotes: m?.conditionNotes ?? '',
    photoFileIds: m?.photoFileIds ?? [],
    notes: m?.notes ?? '',
    status: 'WORKING',
    locationType: 'STORE',
    siteId: '',
    startDate: todayIso(),
  };
}

export function MachineForm({
  machine,
  options,
}: {
  machine: MachineDetail | null;
  options: MachineFormOptions;
}) {
  const router = useRouter();
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const isEdit = !!machine;

  // Raw values are sent and validated again on the server.
  const form = useForm<FormValues>({
    resolver: zodResolver(
      isEdit ? updateMachineSchema : createMachineSchema,
    ) as unknown as Resolver<FormValues>,
    defaultValues: toFormValues(machine),
    mode: 'onTouched',
  });
  const { control, handleSubmit, formState, setError: setFieldError } = form;
  const submitBlocked = useSubmitBlocked(formState, isEdit);
  const [meterUnit, meterReading, chargeToSite] = useWatch({
    control,
    name: ['meterUnit', 'meterReading', 'chargeToSite'],
  });

  const onSubmit = handleSubmit(async () => {
    setError(null);
    const values = form.getValues();
    if (isEdit) {
      const { status: _s, locationType: _l, siteId: _si, startDate: _d, ...details } = values;
      const res = await updateMachineAction({
        ...details,
        id: machine.id,
      } satisfies UpdateMachineInput);
      if (!res.ok) return setError(applyActionErrors(res, setFieldError));
      notify.success(M.saved);
      router.push(`/machines/${machine.id}`);
      router.refresh();
    } else {
      const { id: _ignored, ...input } = values;
      const res = await createMachineAction(input);
      if (!res.ok) return setError(applyActionErrors(res, setFieldError));
      notify.success(M.created(res.data.machineNo));
      router.push(`/machines/${res.data.id}`);
      router.refresh();
    }
  });

  return (
    <Box component="form" method="post" onSubmit={onSubmit} noValidate>
      <Stack spacing={2.5}>
        {error ? <Alert severity="error">{error}</Alert> : null}

        <FormSection title={M.sections.machine}>
          <FormTextField
            control={control}
            name="name"
            label={M.fields.name}
            required
            placeholder={M.placeholders.name}
            autoFocus={!isEdit}
          />
          <FormAutocompleteField
            control={control}
            name="categoryId"
            label={M.fields.category}
            required
            options={options.categories}
          />
          <FormTextField
            control={control}
            name="brand"
            label={M.fields.brand}
            placeholder={M.placeholders.brand}
          />
          <FormTextField
            control={control}
            name="model"
            label={M.fields.model}
            placeholder={M.placeholders.model}
          />
          <FormTextField control={control} name="serialNo" label={M.fields.serialNo} />
          <FormTextField
            control={control}
            name="registrationNo"
            label={M.fields.registrationNo}
            helperText={M.fields.registrationHelp}
            autoCapitalize="characters"
          />
        </FormSection>

        {!isEdit ? (
          <FormSection title={M.sections.start} subtitle={M.sections.startSub}>
            <LocationField
              control={control}
              typeName="locationType"
              siteName="siteId"
              sites={options.sites}
              required
            />
            <FormSelectField
              control={control}
              name="status"
              label={M.fields.startStatus}
              required
              options={(['WORKING', 'UNDER_REPAIR', 'BROKEN'] as const).map((v) => ({
                value: v,
                label: M.statuses[v],
              }))}
            />
            <FormDateField
              control={control}
              name="startDate"
              label={M.fields.startDate}
              required
              maxDate={todayIso()}
            />
          </FormSection>
        ) : null}

        <FormSection title={M.sections.purchase}>
          <FormDateField
            control={control}
            name="purchaseDate"
            label={M.fields.purchaseDate}
            maxDate={todayIso()}
          />
          <FormMoneyField control={control} name="purchasePrice" label={M.fields.purchasePrice} />
          <FormSwitchField
            control={control}
            name="chargeToSite"
            label={M.fields.chargeToSite}
            helperText={M.charge.help}
          />
          {chargeToSite ? (
            <FormAutocompleteField
              control={control}
              name="chargeSiteId"
              label={M.fields.chargeSite}
              required
              options={options.chargeSites}
            />
          ) : null}
          <FormTextField
            control={control}
            name="purchasedFrom"
            label={M.fields.purchasedFrom}
            placeholder={M.placeholders.purchasedFrom}
          />
          <FormTextField
            control={control}
            name="purchaseLocation"
            label={M.fields.purchaseLocation}
            placeholder={M.placeholders.purchaseLocation}
          />
          <FormDateField control={control} name="warrantyUntil" label={M.fields.warrantyUntil} />
        </FormSection>

        <FormSection title={M.sections.meter} subtitle={M.sections.meterSub}>
          <FormRadioField
            control={control}
            name="meterUnit"
            label={M.fields.meterUnit}
            options={METER_UNITS.map((v) => ({ value: v, label: M.meterUnits[v] }))}
          />
          {/* A reading left under "No meter" is refused, so keep it visible to be cleared. */}
          {meterUnit !== 'NONE' || meterReading ? (
            <FormTextField
              control={control}
              name="meterReading"
              label={M.fields.meterReading}
              inputMode="decimal"
              slotProps={{
                input: {
                  endAdornment: (
                    <Box sx={{ color: 'text.secondary' }}>{M.meterShort[meterUnit ?? 'NONE']}</Box>
                  ),
                },
              }}
            />
          ) : null}
        </FormSection>

        <FormSection title={M.sections.notes} columns={1}>
          <FormTextField
            control={control}
            name="conditionNotes"
            label={M.fields.conditionNotes}
            placeholder={M.placeholders.conditionNotes}
          />
          <MultiPhotoField
            control={control}
            name="photoFileIds"
            label={M.fields.photos}
            purpose="MACHINE_PHOTO"
          />
          <FormTextField
            control={control}
            name="notes"
            label={M.fields.notes}
            multiline
            minRows={3}
          />
        </FormSection>

        <Box
          sx={{
            position: 'sticky',
            bottom: 'var(--bottom-bar, 0px)',
            zIndex: 2,
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 1,
            py: 1.5,
            bgcolor: 'background.paper',
            borderTop: 1,
            borderColor: 'divider',
          }}
        >
          <Button
            variant="outlined"
            onClick={() => router.back()}
            disabled={formState.isSubmitting}
          >
            {t.common.cancel}
          </Button>
          <Button
            type="submit"
            variant="contained"
            loading={formState.isSubmitting}
            disabled={submitBlocked}
          >
            {isEdit ? t.common.save : M.add}
          </Button>
        </Box>
      </Stack>
    </Box>
  );
}
