'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import Stack from '@mui/material/Stack';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { useSubmitBlocked } from '@/components/form/use-hydrated';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FileUploadField } from '@/components/form/FileUploadField';
import { FormSelectField, FormTextField } from '@/components/form/fields';
import { FormSection } from '@/components/form/FormSection';
import {
  FormAutocompleteField,
  FormDateField,
  FormMoneyField,
  FormMultiSelectField,
  FormSwitchField,
} from '@/components/form/more-fields';
import { PhoneListField } from '@/components/form/PhoneListField';
import {
  EMPLOYEE_STATUSES,
  EMPLOYMENT_TYPES,
  SKILL_LEVELS,
  type EmploymentType,
} from '@/lib/employees';
import { dayjs, formatDate } from '@/lib/format';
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
  employeeSchema,
  updateEmployeeSchema,
  type EmployeeInput,
  type UpdateEmployeeInput,
} from '@/lib/validation/employee';
import type { EmployeeDetail } from '@/server/services/employee.service';
import { createEmployeeAction, updateEmployeeAction } from './actions';

const S = t.employees;
const opts = <K extends string>(keys: readonly K[], labels: Record<K, string>) =>
  keys.map((k) => ({ value: k, label: labels[k] }));

interface Props {
  employee: EmployeeDetail | null;
  /** Types the user may choose (active ones, plus any already on this employee). */
  typeOptions: { value: string; label: string }[];
  knownCities: string[];
}

function toFormValues(e: EmployeeDetail | null): UpdateEmployeeInput {
  if (!e) {
    return {
      id: '00000000-0000-4000-8000-000000000000',
      firstName: '',
      lastName: '',
      nameWithInitials: '',
      callingName: '',
      nic: '',
      primaryTypeId: '',
      skillIds: [],
      skillLevel: '' as never,
      employmentType: 'DAILY_WAGE',
      payRate: '',
      otHourlyRate: '',
      joinDate: dayjs().format('YYYY-MM-DD'),
      leftDate: '',
      status: 'ACTIVE',
      doNotRehire: false,
      doNotRehireReason: '',
      phones: [{ number: '', label: 'MOBILE', isPrimary: true }],
      addressLine: '',
      city: '',
      district: '' as never,
      province: '' as never,
      emergencyContactName: '',
      emergencyContactPhone: '',
      emergencyContactRelationship: '',
      bankName: '',
      bankBranch: '',
      bankAccountNo: '',
      photoFileId: null,
      nicFrontFileId: null,
      nicBackFileId: null,
      notes: '',
    };
  }
  return {
    id: e.id,
    firstName: e.firstName,
    lastName: e.lastName,
    nameWithInitials: e.nameWithInitials ?? '',
    callingName: e.callingName ?? '',
    nic: e.nic,
    primaryTypeId: e.primaryTypeId,
    skillIds: e.skills.map((s) => s.id),
    skillLevel: e.skillLevel,
    employmentType: e.employmentType,
    payRate: e.payRate,
    otHourlyRate: e.otHourlyRate ?? '',
    joinDate: e.joinDate,
    leftDate: e.leftDate ?? '',
    status: e.status,
    doNotRehire: e.doNotRehire,
    doNotRehireReason: e.doNotRehireReason ?? '',
    phones: e.phones.map((p) => ({ ...p, number: formatPhone(p.number) })),
    addressLine: e.addressLine,
    city: e.city,
    district: e.district as never,
    province: e.province as never,
    emergencyContactName: e.emergencyContactName ?? '',
    emergencyContactPhone: e.emergencyContactPhone ? formatPhone(e.emergencyContactPhone) : '',
    emergencyContactRelationship: e.emergencyContactRelationship ?? '',
    bankName: e.bankName ?? '',
    bankBranch: e.bankBranch ?? '',
    bankAccountNo: e.bankAccountNo ?? '',
    photoFileId: e.photoFileId,
    nicFrontFileId: e.nicFrontFileId,
    nicBackFileId: e.nicBackFileId,
    notes: e.notes ?? '',
  };
}

const PAY_LABEL: Record<EmploymentType, string> = {
  DAILY_WAGE: S.fields.payRateDaily,
  MONTHLY: S.fields.payRateMonthly,
  CONTRACT: S.fields.payRateContract,
};

export function EmployeeForm({ employee, typeOptions, knownCities }: Props) {
  const router = useRouter();
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const isEdit = !!employee;

  // Create and edit share one form shape; the id is ignored on create.
  const form = useForm<UpdateEmployeeInput>({
    resolver: zodResolver(
      isEdit ? updateEmployeeSchema : (employeeSchema as unknown as typeof updateEmployeeSchema),
    ),
    defaultValues: toFormValues(employee),
    mode: 'onTouched',
  });
  const { control, handleSubmit, setValue, formState, setError: setFieldError } = form;
  const submitBlocked = useSubmitBlocked(formState, isEdit);
  const [nic, province, employmentType, status, doNotRehire, primaryTypeId] = useWatch({
    control,
    name: ['nic', 'province', 'employmentType', 'status', 'doNotRehire', 'primaryTypeId'],
  });

  const nicInfo = nic ? parseNic(nic) : null;
  const districtOptions = (
    province ? [...PROVINCE_DISTRICTS[province as Province]] : DISTRICTS
  ).map((d) => ({
    value: d,
    label: d,
  }));
  const skillOptions = typeOptions.filter((o) => o.value !== primaryTypeId);

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    if (isEdit) {
      const res = await updateEmployeeAction(values);
      if (!res.ok) return setError(applyActionErrors(res, setFieldError));
      notify.success(S.saved);
      router.push(`/employees/${employee.id}`);
      router.refresh();
    } else {
      const { id: _ignored, ...input } = values;
      const res = await createEmployeeAction(input as EmployeeInput);
      if (!res.ok) return setError(applyActionErrors(res, setFieldError));
      notify.success(S.created(res.data.employeeNo));
      router.push(`/employees/${res.data.id}`);
      router.refresh();
    }
  });

  return (
    <Box component="form" method="post" onSubmit={onSubmit} noValidate>
      <Stack spacing={2.5}>
        {error ? <Alert severity="error">{error}</Alert> : null}

        <FormSection title={S.sections.personal} subtitle={S.sections.personalSub}>
          <FormTextField
            control={control}
            name="firstName"
            label={S.fields.firstName}
            required
            placeholder={S.placeholders.firstName}
            autoFocus={!isEdit}
          />
          <FormTextField
            control={control}
            name="lastName"
            label={S.fields.lastName}
            required
            placeholder={S.placeholders.lastName}
          />
          <FormTextField
            control={control}
            name="nameWithInitials"
            label={S.fields.nameWithInitials}
            placeholder={S.placeholders.nameWithInitials}
          />
          <FormTextField
            control={control}
            name="callingName"
            label={S.fields.callingName}
            placeholder={S.placeholders.callingName}
          />
          <FormTextField
            control={control}
            name="nic"
            label={S.fields.nic}
            required
            placeholder={S.placeholders.nic}
            autoCapitalize="characters"
            helperText={
              nicInfo
                ? S.nicRead(
                    formatDate(nicInfo.dateOfBirth),
                    S.genders[nicInfo.gender],
                    ageOn(nicInfo.dateOfBirth),
                  )
                : undefined
            }
          />
        </FormSection>

        <FormSection title={S.sections.work}>
          <FormAutocompleteField
            control={control}
            name="primaryTypeId"
            label={S.fields.type}
            required
            options={typeOptions}
            placeholder="ex. Mason"
          />
          <FormMultiSelectField
            control={control}
            name="skillIds"
            label={S.fields.skills}
            options={skillOptions}
            helperText={S.fields.skillsHelp}
          />
          <FormSelectField
            control={control}
            name="skillLevel"
            label={S.fields.skillLevel}
            required
            options={opts(SKILL_LEVELS, S.skillLevels)}
          />
          <FormSelectField
            control={control}
            name="employmentType"
            label={S.fields.employmentType}
            required
            options={opts(EMPLOYMENT_TYPES, S.employmentTypes)}
          />
          <FormMoneyField
            control={control}
            name="payRate"
            label={PAY_LABEL[employmentType ?? 'DAILY_WAGE']}
            required
            placeholder="ex. 3500"
          />
          <FormMoneyField
            control={control}
            name="otHourlyRate"
            label={S.fields.otHourlyRate}
            helperText={S.fields.otHelp}
          />
          <FormDateField control={control} name="joinDate" label={S.fields.joinDate} required />
          <FormSelectField
            control={control}
            name="status"
            label={S.fields.status}
            required
            options={opts(EMPLOYEE_STATUSES, S.statuses)}
          />
          {status === 'LEFT' || form.getValues('leftDate') ? (
            <FormDateField
              control={control}
              name="leftDate"
              label={S.fields.leftDate}
              required={status === 'LEFT'}
            />
          ) : null}
          <Box className="span-all">
            <FormSwitchField control={control} name="doNotRehire" label={S.fields.doNotRehire} />
            <Collapse in={!!doNotRehire} unmountOnExit>
              <Box sx={{ mt: 1.5 }}>
                <FormTextField
                  control={control}
                  name="doNotRehireReason"
                  label={S.fields.doNotRehireReason}
                  required
                  multiline
                  minRows={2}
                />
              </Box>
            </Collapse>
          </Box>
        </FormSection>

        <FormSection title={S.sections.contact} columns={3}>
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
            onValueChange={(value) => {
              const p = value as Province;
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

        <FormSection title={S.sections.emergency} columns={3}>
          <FormTextField
            control={control}
            name="emergencyContactName"
            label={S.fields.emergencyName}
          />
          <FormTextField
            control={control}
            name="emergencyContactPhone"
            label={S.fields.emergencyPhone}
            inputMode="tel"
            placeholder="077 123 4567"
          />
          <FormTextField
            control={control}
            name="emergencyContactRelationship"
            label={S.fields.emergencyRelationship}
            placeholder={S.placeholders.emergencyRelationship}
          />
        </FormSection>

        <FormSection title={S.sections.bank} subtitle={S.sections.bankSub} columns={3}>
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
            name="bankAccountNo"
            label={S.fields.bankAccountNo}
            inputMode="numeric"
          />
        </FormSection>

        <FormSection title={S.sections.documents} columns={3}>
          <FileUploadField
            control={control}
            name="photoFileId"
            label={S.fields.photo}
            purpose="EMPLOYEE_PHOTO"
            round
          />
          <FileUploadField
            control={control}
            name="nicFrontFileId"
            label={S.fields.nicFront}
            purpose="EMPLOYEE_NIC"
          />
          <FileUploadField
            control={control}
            name="nicBackFileId"
            label={S.fields.nicBack}
            purpose="EMPLOYEE_NIC"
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
