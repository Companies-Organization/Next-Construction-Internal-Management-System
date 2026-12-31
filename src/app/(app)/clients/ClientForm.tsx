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
import { EmailListField } from '@/components/form/EmailListField';
import { FormSelectField, FormTextField } from '@/components/form/fields';
import { FormRadioField } from '@/components/form/FormRadioField';
import { FormSection } from '@/components/form/FormSection';
import { FormAutocompleteField } from '@/components/form/more-fields';
import { PhoneListField } from '@/components/form/PhoneListField';
import { CLIENT_ORIGINS, CLIENT_STATUSES, CLIENT_TYPES } from '@/lib/clients';
import { COUNTRIES, SRI_LANKA } from '@/lib/countries';
import { formatDate } from '@/lib/format';
import { ageOn, parseNic } from '@/lib/nic';
import { formatPhone } from '@/lib/phone';
import {
  DISTRICTS,
  PROVINCE_DISTRICTS,
  PROVINCES,
  provinceOfDistrict,
  type Province,
} from '@/lib/sri-lanka';
import { t } from '@/lib/strings/en';
import {
  clientSchema,
  updateClientSchema,
  type ClientInput,
  type UpdateClientInput,
} from '@/lib/validation/client';
import type { ClientDetail } from '@/server/services/client.service';
import { createClientAction, updateClientAction } from './actions';

const S = t.clients;
const NEW_ID = '00000000-0000-4000-8000-000000000000';
const opts = <K extends string>(keys: readonly K[], labels: Record<K, string>) =>
  keys.map((k) => ({ value: k, label: labels[k] }));
const FOREIGN_COUNTRIES = COUNTRIES.filter(([c]) => c !== SRI_LANKA).map(([value, label]) => ({
  value,
  label,
}));

function toFormValues(c: ClientDetail | null): UpdateClientInput {
  if (!c) {
    return {
      id: NEW_ID,
      clientType: 'INDIVIDUAL',
      companyName: '',
      businessRegNo: '',
      firstName: '',
      lastName: '',
      contactDesignation: '',
      origin: 'LOCAL',
      countryCode: SRI_LANKA,
      nic: '',
      passportNo: '',
      phones: [{ number: '', label: 'MOBILE', isPrimary: true }],
      emails: [],
      addressLine: '',
      city: '',
      district: '',
      province: '',
      status: 'ACTIVE',
      notes: '',
    };
  }
  return {
    id: c.id,
    clientType: c.clientType,
    companyName: c.companyName ?? '',
    businessRegNo: c.businessRegNo ?? '',
    firstName: c.firstName,
    lastName: c.lastName,
    contactDesignation: c.contactDesignation ?? '',
    origin: c.origin,
    countryCode: c.countryCode,
    nic: c.nic ?? '',
    passportNo: c.passportNo ?? '',
    phones: c.phones.map((p) => ({ ...p, number: formatPhone(p.number) })),
    emails: c.emails.map((value) => ({ value })),
    addressLine: c.addressLine,
    city: c.city ?? '',
    district: (c.district ?? '') as never,
    province: (c.province ?? '') as never,
    status: c.status,
    notes: c.notes ?? '',
  };
}

export function ClientForm({
  client,
  knownCities,
}: {
  client: ClientDetail | null;
  knownCities: string[];
}) {
  const router = useRouter();
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const isEdit = !!client;

  // The schema checks the form in the browser for instant feedback. On submit we send the raw
  // form values (getValues), which the server validates again, so the resolver's transformed
  // output is never used and can be typed as the input shape.
  const form = useForm<UpdateClientInput>({
    resolver: zodResolver(
      isEdit ? updateClientSchema : clientSchema,
    ) as unknown as Resolver<UpdateClientInput>,
    defaultValues: toFormValues(client),
    mode: 'onTouched',
  });
  const { control, handleSubmit, setValue, formState, setError: setFieldError } = form;
  const submitBlocked = useSubmitBlocked(formState, isEdit);
  const [clientType, origin, province, nic] = useWatch({
    control,
    name: ['clientType', 'origin', 'province', 'nic'],
  });
  const isCompany = clientType === 'COMPANY';
  const isLocal = origin === 'LOCAL';
  const nicInfo = isLocal && nic ? parseNic(nic) : null;

  const districtOptions = (
    province ? [...PROVINCE_DISTRICTS[province as Province]] : DISTRICTS
  ).map((d) => ({ value: d, label: d }));

  const onSubmit = handleSubmit(async () => {
    const values = form.getValues();
    setError(null);
    if (isEdit) {
      const res = await updateClientAction(values);
      if (!res.ok) return setError(applyActionErrors(res, setFieldError));
      notify.success(S.saved);
      router.push(`/clients/${client.id}`);
      router.refresh();
    } else {
      const { id: _ignored, ...input } = values;
      const res = await createClientAction(input satisfies ClientInput);
      if (!res.ok) return setError(applyActionErrors(res, setFieldError));
      notify.success(S.created(res.data.clientNo));
      router.push(`/clients/${res.data.id}`);
      router.refresh();
    }
  });

  return (
    <Box component="form" method="post" onSubmit={onSubmit} noValidate>
      <Stack spacing={2.5}>
        {error ? <Alert severity="error">{error}</Alert> : null}

        <FormSection title={S.sections.client}>
          <FormRadioField
            control={control}
            name="clientType"
            label={S.fields.clientType}
            required
            options={opts(CLIENT_TYPES, S.types)}
          />
          <FormRadioField
            control={control}
            name="origin"
            label={S.fields.origin}
            required
            options={opts(CLIENT_ORIGINS, S.origins)}
            onValueChange={(v) => {
              // Local clients are always in Sri Lanka; foreign ones must pick a country.
              setValue('countryCode', v === 'LOCAL' ? SRI_LANKA : '', { shouldDirty: true });
            }}
          />
          {isCompany ? (
            <>
              <FormTextField
                control={control}
                name="companyName"
                label={S.fields.companyName}
                required
                placeholder={S.placeholders.companyName}
              />
              <FormTextField
                control={control}
                name="businessRegNo"
                label={S.fields.businessRegNo}
                placeholder={S.placeholders.businessRegNo}
              />
            </>
          ) : null}
          {!isLocal ? (
            <FormAutocompleteField
              control={control}
              name="countryCode"
              label={S.fields.country}
              required
              options={FOREIGN_COUNTRIES}
              placeholder="ex. United Kingdom"
            />
          ) : null}
          <FormSelectField
            control={control}
            name="status"
            label={S.fields.status}
            required
            options={opts(CLIENT_STATUSES, S.statuses)}
          />
        </FormSection>

        <FormSection
          title={S.sections.identity}
          subtitle={isLocal ? S.sections.identityLocalSub : S.sections.identityForeignSub}
        >
          <FormTextField
            control={control}
            name="firstName"
            label={isCompany ? S.fields.contactFirstName : S.fields.firstName}
            required
            placeholder={S.placeholders.firstName}
          />
          <FormTextField
            control={control}
            name="lastName"
            label={isCompany ? S.fields.contactLastName : S.fields.lastName}
            required
            placeholder={S.placeholders.lastName}
          />
          {isCompany ? (
            <FormTextField
              control={control}
              name="contactDesignation"
              label={S.fields.contactDesignation}
              placeholder={S.placeholders.contactDesignation}
            />
          ) : null}
          {isLocal ? (
            <FormTextField
              control={control}
              name="nic"
              label={isCompany ? S.fields.nicOptional : S.fields.nic}
              required={!isCompany}
              placeholder={S.placeholders.nic}
              autoCapitalize="characters"
              helperText={
                nicInfo
                  ? t.employees.nicRead(
                      formatDate(nicInfo.dateOfBirth),
                      t.employees.genders[nicInfo.gender],
                      ageOn(nicInfo.dateOfBirth),
                    )
                  : undefined
              }
            />
          ) : (
            <FormTextField
              control={control}
              name="passportNo"
              label={isCompany ? S.fields.passportOptional : S.fields.passportNo}
              required={!isCompany}
              placeholder={S.placeholders.passportNo}
              autoCapitalize="characters"
            />
          )}
        </FormSection>

        <FormSection
          title={S.sections.contact}
          subtitle={!isLocal ? S.sections.contactForeignHint : undefined}
        >
          <Box className="span-all">
            <PhoneListField
              control={control}
              name="phones"
              setValue={setValue}
              label={S.fields.phones}
              required
            />
          </Box>
          <Box className="span-all">
            <EmailListField control={control} name="emails" label={S.fields.emails} />
          </Box>
        </FormSection>

        <FormSection title={S.sections.address} columns={3}>
          <Box className="span-all">
            <FormTextField
              control={control}
              name="addressLine"
              label={isLocal ? S.fields.address : S.fields.addressForeign}
              required
              placeholder={isLocal ? S.placeholders.address : S.placeholders.addressForeign}
              multiline={!isLocal}
              minRows={!isLocal ? 2 : undefined}
            />
          </Box>
          {isLocal ? (
            <>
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
                  if (p)
                    setValue('province', p as never, { shouldDirty: true, shouldValidate: true });
                }}
              />
              <FormAutocompleteField
                control={control}
                name="city"
                label={S.fields.city}
                required
                freeSolo
                options={knownCities.map((c) => ({ value: c, label: c }))}
                placeholder={S.placeholders.city}
              />
            </>
          ) : (
            <FormTextField control={control} name="city" label={S.fields.cityOptional} />
          )}
        </FormSection>

        <FormSection title={S.sections.notes} columns={1}>
          <FormTextField
            control={control}
            name="notes"
            label={S.fields.notes}
            multiline
            minRows={3}
            placeholder={S.placeholders.notes}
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
