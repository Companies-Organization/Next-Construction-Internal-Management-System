'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import { useState } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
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
import {
  allowedNextStatuses,
  FINAL_STATUSES,
  LOCATION_TYPES,
  MAINTENANCE_TYPES,
} from '@/lib/machines';
import { t } from '@/lib/strings/en';
import {
  maintenanceSchema,
  moveMachineSchema,
  statusChangeSchema,
  type MaintenanceInput,
  type MoveMachineInput,
  type StatusChangeInput,
} from '@/lib/validation/machine';
import type { MachineDetail, MachineFormOptions } from '@/server/services/machine.service';
import { addMaintenanceAction, changeStatusAction, moveMachineAction } from '../actions';
import { locationText } from '../MachinesTable';

const M = t.machines;
const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });

interface DialogProps {
  machine: MachineDetail;
  options: MachineFormOptions;
  onClose: () => void;
  onSaved: () => void;
}

export function MoveDialog({ machine, options, onClose, onSaved }: DialogProps) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const sites = options.sites.filter((s) => s.value !== machine.siteId);
  const form = useForm<MoveMachineInput>({
    resolver: zodResolver(moveMachineSchema) as unknown as Resolver<MoveMachineInput>,
    defaultValues: {
      machineId: machine.id,
      toType: machine.locationType === 'STORE' ? 'SITE' : 'STORE',
      toSiteId: '',
      movedOn: todayIso(),
      movedByEmployeeId: '',
      reason: '',
    },
  });
  const toType = useWatch({ control: form.control, name: 'toType' });
  const onSubmit = form.handleSubmit(async () => {
    setError(null);
    const res = await moveMachineAction(form.getValues());
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(M.move.saved);
    onSaved();
  });
  return (
    <FormDialog
      open
      title={M.move.title(machine.machineNo)}
      subtitle={M.move.subtitle(locationText(machine))}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={M.move.button}
      error={error}
    >
      <FormRadioField
        control={form.control}
        name="toType"
        label={M.move.to}
        required
        options={LOCATION_TYPES.map((v) => ({ value: v, label: M.locationTypes[v] }))}
      />
      {toType === 'SITE' ? (
        sites.length ? (
          <FormAutocompleteField
            control={form.control}
            name="toSiteId"
            label={M.move.site}
            required
            options={sites}
          />
        ) : (
          <Alert severity="info">{M.move.noSites}</Alert>
        )
      ) : null}
      <FormDateField
        control={form.control}
        name="movedOn"
        label={M.move.date}
        required
        maxDate={todayIso()}
      />
      <FormAutocompleteField
        control={form.control}
        name="movedByEmployeeId"
        label={M.move.movedBy}
        helperText={M.move.movedByHelp}
        options={options.employees}
      />
      <FormTextField
        control={form.control}
        name="reason"
        label={M.move.reason}
        placeholder={M.move.reasonPh}
      />
    </FormDialog>
  );
}

export function MaintenanceDialog({ machine, onClose, onSaved }: Omit<DialogProps, 'options'>) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const needsRepair = machine.status === 'BROKEN' || machine.status === 'UNDER_REPAIR';
  const unit = M.meterShort[machine.meterUnit];
  const form = useForm<MaintenanceInput>({
    resolver: zodResolver(maintenanceSchema) as unknown as Resolver<MaintenanceInput>,
    defaultValues: {
      machineId: machine.id,
      date: todayIso(),
      type: needsRepair ? 'REPAIR' : 'SERVICE',
      description: '',
      cost: '',
      vendor: '',
      meterReading: '',
      nextServiceDate: '',
      nextServiceMeter: '',
      billFileId: null,
      markWorking: needsRepair,
    },
  });
  const onSubmit = form.handleSubmit(async () => {
    setError(null);
    const res = await addMaintenanceAction(form.getValues());
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(M.maintenance.saved);
    onSaved();
  });
  const meterAdornment = {
    input: { endAdornment: <Box sx={{ color: 'text.secondary' }}>{unit}</Box> },
  };
  return (
    <FormDialog
      open
      title={M.maintenance.title}
      subtitle={`${machine.machineNo} · ${machine.name}`}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={M.maintenance.button}
      error={error}
    >
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <FormSelectField
          control={form.control}
          name="type"
          label={M.maintenance.type}
          required
          options={MAINTENANCE_TYPES.map((v) => ({ value: v, label: M.maintenanceTypes[v] }))}
        />
        <FormDateField
          control={form.control}
          name="date"
          label={M.maintenance.date}
          required
          maxDate={todayIso()}
        />
      </Box>
      <FormTextField
        control={form.control}
        name="description"
        label={M.maintenance.description}
        required
        placeholder={M.maintenance.descriptionPh}
      />
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <FormMoneyField control={form.control} name="cost" label={M.maintenance.cost} />
        <FormTextField control={form.control} name="vendor" label={M.maintenance.vendor} />
      </Box>
      {machine.meterUnit !== 'NONE' ? (
        <Box
          sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' } }}
        >
          <FormTextField
            control={form.control}
            name="meterReading"
            label={M.maintenance.meterReading}
            inputMode="decimal"
            helperText={
              machine.meterReading ? `${t.common.last}: ${machine.meterReading} ${unit}` : undefined
            }
            slotProps={meterAdornment}
          />
          <FormDateField
            control={form.control}
            name="nextServiceDate"
            label={M.maintenance.nextServiceDate}
          />
          <FormTextField
            control={form.control}
            name="nextServiceMeter"
            label={M.maintenance.nextServiceMeter}
            inputMode="decimal"
            slotProps={meterAdornment}
          />
        </Box>
      ) : (
        <FormDateField
          control={form.control}
          name="nextServiceDate"
          label={M.maintenance.nextServiceDate}
        />
      )}
      <FileUploadField
        control={form.control}
        name="billFileId"
        label={M.maintenance.bill}
        purpose="MAINTENANCE_BILL"
      />
      {needsRepair ? (
        <FormSwitchField
          control={form.control}
          name="markWorking"
          label={M.maintenance.markWorking}
        />
      ) : null}
    </FormDialog>
  );
}

export function StatusDialog({ machine, options, onClose, onSaved }: DialogProps) {
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const next = allowedNextStatuses(machine.status);
  const isMissing = machine.status === 'MISSING';
  const form = useForm<StatusChangeInput>({
    resolver: zodResolver(statusChangeSchema) as unknown as Resolver<StatusChangeInput>,
    defaultValues: {
      machineId: machine.id,
      toStatus: next[0],
      date: todayIso(),
      reason: '',
      lastSeen: '',
      foundType: isMissing ? machine.locationType : undefined,
      foundSiteId: isMissing ? (machine.siteId ?? '') : '',
      disposalValue: '',
    },
  });
  const [toStatus, foundType] = useWatch({
    control: form.control,
    name: ['toStatus', 'foundType'],
  });
  const isFound = isMissing && (toStatus === 'WORKING' || toStatus === 'BROKEN');
  const onSubmit = form.handleSubmit(async () => {
    setError(null);
    const values = form.getValues();
    const res = await changeStatusAction(
      isFound ? values : { ...values, foundType: undefined, foundSiteId: null },
    );
    if (!res.ok) return setError(applyActionErrors(res, form.setError));
    notify.success(M.status.saved);
    onSaved();
  });
  const label = (s: (typeof next)[number]) =>
    isMissing && (s === 'WORKING' || s === 'BROKEN')
      ? `${M.found} — ${M.statuses[s]}`
      : M.statuses[s];
  return (
    <FormDialog
      open
      title={M.status.title(machine.machineNo)}
      subtitle={M.status.subtitle(M.statuses[machine.status])}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={form.formState.isSubmitting}
      submitLabel={M.status.button}
      submitColor={FINAL_STATUSES.includes(toStatus) ? 'error' : 'primary'}
      error={error}
    >
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <FormSelectField
          control={form.control}
          name="toStatus"
          label={M.status.to}
          required
          options={next.map((s) => ({ value: s, label: label(s) }))}
        />
        <FormDateField
          control={form.control}
          name="date"
          label={M.status.date}
          required
          maxDate={todayIso()}
        />
      </Box>
      {toStatus === 'MISSING' ? (
        <FormTextField
          control={form.control}
          name="lastSeen"
          label={M.status.lastSeen}
          required
          placeholder={M.status.lastSeenPh}
        />
      ) : null}
      {isFound ? (
        <>
          <FormRadioField
            control={form.control}
            name="foundType"
            label={M.status.foundAt}
            options={LOCATION_TYPES.map((v) => ({ value: v, label: M.locationTypes[v] }))}
          />
          {foundType === 'SITE' ? (
            <FormAutocompleteField
              control={form.control}
              name="foundSiteId"
              label={M.status.foundSite}
              required
              options={options.sites}
            />
          ) : null}
        </>
      ) : null}
      {toStatus === 'DISPOSED' ? (
        <FormMoneyField
          control={form.control}
          name="disposalValue"
          label={M.status.disposalValue}
        />
      ) : null}
      <FormTextField
        control={form.control}
        name="reason"
        label={M.status.reason}
        required={
          toStatus === 'BROKEN' ||
          toStatus === 'MISSING' ||
          toStatus === 'LOST' ||
          toStatus === 'DISPOSED'
        }
        placeholder={M.status.reasonPh}
        multiline
        minRows={2}
      />
      {FINAL_STATUSES.includes(toStatus) ? (
        <Alert severity="warning">{M.status.finalWarning}</Alert>
      ) : null}
    </FormDialog>
  );
}
