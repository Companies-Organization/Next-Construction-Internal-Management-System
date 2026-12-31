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
import { FormSection } from '@/components/form/FormSection';
import { FormAutocompleteField } from '@/components/form/more-fields';
import { PhoneListField } from '@/components/form/PhoneListField';
import { formatPhone } from '@/lib/phone';
import {
  DISTRICTS,
  PROVINCE_DISTRICTS,
  PROVINCES,
  provinceOfDistrict,
  type Province,
} from '@/lib/sri-lanka';
import { t } from '@/lib/strings/en';
import { SUPPLIER_STATUSES } from '@/lib/suppliers';
import {
  supplierSchema,
  updateSupplierSchema,
  type SupplierInput,
  type UpdateSupplierInput,
} from '@/lib/validation/supplier';
import type { SupplierDetail } from '@/server/services/supplier.service';
import { createSupplierAction, updateSupplierAction } from './actions';

const S = t.suppliers;
const NEW_ID = '00000000-0000-4000-8000-000000000000';

function toFormValues(s: SupplierDetail | null): UpdateSupplierInput {
  if (!s)
    return {
      id: NEW_ID,
      name: '',
      typeId: '',
      ownerName: '',
      phones: [{ number: '', label: 'MOBILE', isPrimary: true }],
      addressLine: '',
      province: '' as never,
      district: '' as never,
      city: '',
      bankName: '',
      bankBranch: '',
      bankAccountName: '',
      bankAccountNo: '',
      status: 'ACTIVE',
      notes: '',
    };
  return {
    id: s.id,
    name: s.name,
    typeId: s.typeId,
    ownerName: s.ownerName,
    phones: s.phones.map((p) => ({ ...p, number: formatPhone(p.number) })),
    addressLine: s.addressLine ?? '',
    province: s.province as never,
    district: s.district as never,
    city: s.city,
    bankName: s.bankName ?? '',
    bankBranch: s.bankBranch ?? '',
    bankAccountName: s.bankAccountName ?? '',
    bankAccountNo: s.bankAccountNo ?? '',
    status: s.status,
    notes: s.notes ?? '',
  };
}

export function SupplierForm({
  supplier,
  types,
  knownCities,
}: {
  supplier: SupplierDetail | null;
  types: { value: string; label: string }[];
  knownCities: string[];
}) {
  const router = useRouter();
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const isEdit = !!supplier;
  const form = useForm<UpdateSupplierInput>({
    resolver: zodResolver(
      isEdit ? updateSupplierSchema : supplierSchema,
    ) as unknown as Resolver<UpdateSupplierInput>,
    defaultValues: toFormValues(supplier),
    mode: 'onTouched',
  });
  const { control, setValue, formState, setError: setFieldError } = form;
  const submitBlocked = useSubmitBlocked(formState, isEdit);
  const province = useWatch({ control, name: 'province' });
  const districtOptions = (
    province ? [...PROVINCE_DISTRICTS[province as Province]] : DISTRICTS
  ).map((d) => ({ value: d, label: d }));

  const onSubmit = form.handleSubmit(async () => {
    const values = form.getValues();
    setError(null);
    if (isEdit) {
      const res = await updateSupplierAction(values);
      if (!res.ok) return setError(applyActionErrors(res, setFieldError));
      notify.success(S.saved);
      router.push(`/suppliers/${supplier.id}`);
    } else {
      const { id: _ignored, ...input } = values;
      const res = await createSupplierAction(input satisfies SupplierInput);
      if (!res.ok) return setError(applyActionErrors(res, setFieldError));
      notify.success(S.created(res.data.supplierNo));
      router.push(`/suppliers/${res.data.id}`);
    }
    router.refresh();
  });

  return (
    <Box component="form" method="post" onSubmit={onSubmit} noValidate>
      <Stack spacing={2.5}>
        {error ? <Alert severity="error">{error}</Alert> : null}

        <FormSection title={S.sections.business}>
          <FormTextField
            control={control}
            name="name"
            label={S.fields.name}
            required
            placeholder={S.placeholders.name}
          />
          <FormSelectField
            control={control}
            name="typeId"
            label={S.fields.type}
            required
            options={types}
          />
          <FormSelectField
            control={control}
            name="status"
            label={S.fields.status}
            required
            options={SUPPLIER_STATUSES.map((v) => ({ value: v, label: S.statuses[v] }))}
          />
        </FormSection>

        <FormSection title={S.sections.contact}>
          <FormTextField
            control={control}
            name="ownerName"
            label={S.fields.ownerName}
            required
            placeholder={S.placeholders.ownerName}
          />
          <Box className="span-all">
            <PhoneListField
              control={control}
              name="phones"
              setValue={setValue}
              label={S.fields.phones}
              required
            />
          </Box>
        </FormSection>

        <FormSection title={S.sections.address} columns={3}>
          <Box className="span-all">
            <FormTextField
              control={control}
              name="addressLine"
              label={S.fields.address}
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
            options={knownCities.map((c) => ({ value: c, label: c }))}
            placeholder={S.placeholders.city}
          />
        </FormSection>

        <FormSection title={S.sections.bank} subtitle={S.sections.bankSub}>
          <FormTextField
            control={control}
            name="bankName"
            label={S.fields.bankName}
            placeholder={S.placeholders.bankName}
          />
          <FormTextField
            control={control}
            name="bankBranch"
            label={S.fields.bankBranch}
            placeholder={S.placeholders.bankBranch}
          />
          <FormTextField
            control={control}
            name="bankAccountName"
            label={S.fields.bankAccountName}
          />
          <FormTextField
            control={control}
            name="bankAccountNo"
            label={S.fields.bankAccountNo}
            placeholder={S.placeholders.bankAccountNo}
            inputMode="numeric"
          />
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
