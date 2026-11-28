'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FileUploadField } from '@/components/form/FileUploadField';
import { FormSelectField, FormTextField } from '@/components/form/fields';
import { FormDialog } from '@/components/form/FormDialog';
import { LocationField } from '@/components/machines/LocationField';
import {
  FormAutocompleteField,
  FormDateField,
  FormMoneyField,
  FormSwitchField,
} from '@/components/form/more-fields';
import {
  allowedNextStatuses,
  FINAL_STATUSES,
  locationChoice,
  MAINTENANCE_TYPES,
  siteOnDate,
  sitesVisitedBy,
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
      <LocationField
        control={form.control}
        typeName="toType"
        siteName="toSiteId"
        sites={options.sites}
        label={M.move.to}
        required
        exclude={locationChoice(machine.locationType, machine.siteId)}
      />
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
      siteId: siteOnDate(machine.movements, todayIso()) ?? '',
      markWorking: needsRepair,
    },
  });
  const date = useWatch({ control: form.control, name: 'date' });
  const siteOptions = sitesVisitedBy(machine.movements, date).map((id) => ({
    value: id,
    label: machine.movements.find((mv) => mv.toSiteId === id)!.to,
  }));
  // Suggest where the machine was on the chosen date, until the user picks something else.
  const pickedSite = useRef(false);
  useEffect(() => {
    if (!date) return; // half-typed date: keep the choice
    const current = form.getValues('siteId');
    const stillValid = !current || sitesVisitedBy(machine.movements, date).includes(current);
    if (pickedSite.current && stillValid) return;
    pickedSite.current = false;
    form.setValue('siteId', siteOnDate(machine.movements, date) ?? '');
  }, [date, form, machine.movements]);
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
      <FormAutocompleteField
        control={form.control}
        name="siteId"
        label={M.maintenance.site}
        helperText={M.maintenance.siteHelp}
        options={siteOptions}
        onValueChange={() => (pickedSite.current = true)}
      />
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
  const toStatus = useWatch({ control: form.control, name: 'toStatus' });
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
          <LocationField
            control={form.control}
            typeName="foundType"
            siteName="foundSiteId"
            sites={options.sites}
            label={M.status.foundAt}
            required
          />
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
