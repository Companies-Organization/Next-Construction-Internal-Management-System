'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import OpenInNew from '@mui/icons-material/OpenInNew';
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
import { FormSection } from '@/components/form/FormSection';
import {
  FormAutocompleteField,
  FormDateField,
  FormMoneyField,
} from '@/components/form/more-fields';
import { MultiPhotoField } from '@/components/form/MultiPhotoField';
import { LinkButton } from '@/components/LinkButton';
import { SITE_STATUSES } from '@/lib/sites';
import {
  DISTRICTS,
  PROVINCE_DISTRICTS,
  PROVINCES,
  provinceOfDistrict,
  type Province,
} from '@/lib/sri-lanka';
import { t } from '@/lib/strings/en';
import {
  normalizeMapUrl,
  siteSchema,
  updateSiteSchema,
  type SiteInput,
  type UpdateSiteInput,
} from '@/lib/validation/site';
import type { Option, SiteDetail } from '@/server/services/site.service';
import { createSiteAction, updateSiteAction } from './actions';

const S = t.sites;
const NEW_ID = '00000000-0000-4000-8000-000000000000';

export interface SiteFormOptions {
  clients: Option[];
  workTypes: Option[];
  contractTypes: (Option & { includesMaterials: boolean })[];
  supervisors: Option[];
  cities: string[];
}

function toFormValues(s: SiteDetail | null, clientId?: string): UpdateSiteInput {
  if (!s) {
    return {
      id: NEW_ID,
      name: '',
      clientId: clientId ?? '',
      workTypeId: '',
      contractTypeId: '',
      status: 'NOT_STARTED',
      supervisorId: '',
      addressLine: '',
      city: '',
      district: '' as never,
      province: '' as never,
      mapUrl: '',
      startDate: '',
      expectedEndDate: '',
      actualEndDate: '',
      contractValue: '',
      budget: '',
      description: '',
      photoFileIds: [],
    };
  }
  return {
    id: s.id,
    name: s.name,
    clientId: s.client.id,
    workTypeId: s.workTypeId,
    contractTypeId: s.contractTypeId,
    status: s.status,
    supervisorId: s.supervisor?.id ?? '',
    addressLine: s.addressLine,
    city: s.city,
    district: s.district as never,
    province: s.province as never,
    mapUrl: s.mapUrl ?? '',
    startDate: s.startDate ?? '',
    expectedEndDate: s.expectedEndDate ?? '',
    actualEndDate: s.actualEndDate ?? '',
    contractValue: s.contractValue,
    budget: s.budget ?? '',
    description: s.description ?? '',
    photoFileIds: s.photoFileIds,
  };
}

export function SiteForm({
  site,
  options,
  presetClientId,
  machinesOnSite = 0,
  openHires = 0,
}: {
  site: SiteDetail | null;
  options: SiteFormOptions;
  presetClientId?: string;
  /** Machines on the site now (edit only): warned about when finishing it. */
  machinesOnSite?: number;
  /** Rented machines on this site that have not been returned. */
  openHires?: number;
}) {
  const router = useRouter();
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const isEdit = !!site;

  // The schema checks the form in the browser; the raw values are sent and validated again on the server.
  const form = useForm<UpdateSiteInput>({
    resolver: zodResolver(
      isEdit ? updateSiteSchema : siteSchema,
    ) as unknown as Resolver<UpdateSiteInput>,
    defaultValues: toFormValues(site, presetClientId),
    mode: 'onTouched',
  });
  const { control, handleSubmit, setValue, formState, setError: setFieldError } = form;
  const submitBlocked = useSubmitBlocked(formState, isEdit);
  const [province, contractTypeId, mapUrl, status, startDate] = useWatch({
    control,
    name: ['province', 'contractTypeId', 'mapUrl', 'status', 'startDate'],
  });
  const districtOptions = (
    province ? [...PROVINCE_DISTRICTS[province as Province]] : DISTRICTS
  ).map((d) => ({ value: d, label: d }));
  const contractType = options.contractTypes.find((c) => c.value === contractTypeId);
  const mapLink = mapUrl ? normalizeMapUrl(mapUrl) : null;
  const showEnd =
    status === 'COMPLETED' || status === 'CANCELLED' || !!form.getValues('actualEndDate');

  const onSubmit = handleSubmit(async () => {
    setError(null);
    const values = form.getValues();
    if (isEdit) {
      const res = await updateSiteAction(values);
      if (!res.ok) return setError(applyActionErrors(res, setFieldError));
      notify.success(S.saved);
      router.push(`/sites/${site.id}`);
      router.refresh();
    } else {
      const { id: _ignored, ...input } = values;
      const res = await createSiteAction(input satisfies SiteInput);
      if (!res.ok) return setError(applyActionErrors(res, setFieldError));
      notify.success(S.created(res.data.siteNo));
      router.push(`/sites/${res.data.id}`);
      router.refresh();
    }
  });

  if (!isEdit && options.clients.length === 0) {
    return (
      <Alert severity="info" action={<LinkButton href="/clients/new">{t.clients.add}</LinkButton>}>
        {S.noClients}
      </Alert>
    );
  }

  return (
    <Box component="form" method="post" onSubmit={onSubmit} noValidate>
      <Stack spacing={2.5}>
        {error ? <Alert severity="error">{error}</Alert> : null}

        <FormSection title={S.sections.project}>
          <Box className="span-all">
            <FormTextField
              control={control}
              name="name"
              label={S.fields.name}
              required
              placeholder={S.placeholders.name}
              autoFocus={!isEdit}
            />
          </Box>
          <FormAutocompleteField
            control={control}
            name="clientId"
            label={S.fields.client}
            required
            options={options.clients}
          />
          <FormSelectField
            control={control}
            name="status"
            label={S.fields.status}
            required
            options={SITE_STATUSES.map((v) => ({ value: v, label: S.statuses[v] }))}
          />
          {machinesOnSite > 0 &&
          (status === 'COMPLETED' || status === 'CANCELLED') &&
          status !== site?.status ? (
            <Alert severity="warning" sx={{ gridColumn: '1 / -1' }}>
              {S.machinesStayHint(machinesOnSite)}
            </Alert>
          ) : null}
          {openHires > 0 &&
          (status === 'COMPLETED' || status === 'CANCELLED') &&
          status !== site?.status ? (
            <Alert severity="warning" sx={{ gridColumn: '1 / -1' }}>
              {t.machineHires.siteWarning(openHires)}
            </Alert>
          ) : null}
          <FormAutocompleteField
            control={control}
            name="workTypeId"
            label={S.fields.workType}
            required
            options={options.workTypes}
          />
          <FormAutocompleteField
            control={control}
            name="contractTypeId"
            label={S.fields.contractType}
            required
            options={options.contractTypes}
            helperText={
              contractType
                ? contractType.includesMaterials
                  ? t.contractTypes.flag.yes
                  : t.contractTypes.flag.no
                : undefined
            }
          />
          <Box className="span-all">
            <FormAutocompleteField
              control={control}
              name="supervisorId"
              label={S.fields.supervisor}
              options={options.supervisors}
              helperText={S.fields.supervisorHelp}
            />
          </Box>
        </FormSection>

        <FormSection title={S.sections.location} subtitle={S.sections.locationSub} columns={3}>
          <Box className="span-all">
            <FormTextField
              control={control}
              name="addressLine"
              label={S.fields.address}
              required
              placeholder={S.placeholders.address}
            />
          </Box>
          <FormSelectField
            control={control}
            name="province"
            label={S.fields.province}
            required
            options={PROVINCES.map((p) => ({ value: p, label: p }))}
            onValueChange={(p) => {
              const d = form.getValues('district');
              if (d && provinceOfDistrict(d) !== p)
                setValue('district', '' as never, { shouldDirty: true });
            }}
          />
          <FormAutocompleteField
            control={control}
            name="district"
            label={S.fields.district}
            required
            options={districtOptions}
            onValueChange={(d) => {
              const p = provinceOfDistrict(d);
              if (p) setValue('province', p as never, { shouldDirty: true, shouldValidate: true });
            }}
          />
          <FormAutocompleteField
            control={control}
            name="city"
            label={S.fields.city}
            required
            freeSolo
            options={options.cities.map((c) => ({ value: c, label: c }))}
            placeholder={S.placeholders.city}
          />
          <Box className="span-all" sx={{ display: 'flex', gap: 1, alignItems: 'flex-end' }}>
            <Box sx={{ flex: 1 }}>
              <FormTextField
                control={control}
                name="mapUrl"
                label={S.fields.mapUrl}
                placeholder={S.placeholders.mapUrl}
                inputMode="url"
              />
            </Box>
            <Button
              variant="outlined"
              href={mapLink ?? '#'}
              target="_blank"
              rel="noopener noreferrer"
              disabled={!mapLink}
              startIcon={<OpenInNew />}
              sx={{ mb: formState.errors.mapUrl ? 3 : 0, whiteSpace: 'nowrap' }}
            >
              {S.openMap}
            </Button>
          </Box>
        </FormSection>

        <FormSection title={S.sections.dates} columns={3}>
          <FormDateField
            control={control}
            name="startDate"
            label={S.fields.startDate}
            required={status === 'IN_PROGRESS' || status === 'ON_HOLD' || status === 'COMPLETED'}
          />
          <FormDateField
            control={control}
            name="expectedEndDate"
            label={S.fields.expectedEndDate}
            minDate={startDate || undefined}
          />
          {showEnd ? (
            <FormDateField
              control={control}
              name="actualEndDate"
              label={S.fields.actualEndDate}
              required={status === 'COMPLETED'}
              minDate={startDate || undefined}
            />
          ) : null}
        </FormSection>

        <FormSection title={S.sections.money} subtitle={S.sections.moneySub}>
          <FormMoneyField
            control={control}
            name="contractValue"
            label={S.fields.contractValue}
            required
            placeholder={S.placeholders.contractValue}
          />
          <FormMoneyField
            control={control}
            name="budget"
            label={S.fields.budget}
            placeholder={S.placeholders.budget}
          />
        </FormSection>

        <FormSection title={S.sections.description} columns={1}>
          <FormTextField
            control={control}
            name="description"
            label={S.fields.description}
            multiline
            minRows={3}
            placeholder={S.placeholders.description}
          />
          <MultiPhotoField
            control={control}
            name="photoFileIds"
            label={S.fields.photos}
            purpose="SITE_PHOTO"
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
            {isEdit ? t.common.save : S.add}
          </Button>
        </Box>
      </Stack>
    </Box>
  );
}
