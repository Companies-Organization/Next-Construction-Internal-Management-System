'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FileUploadField } from '@/components/form/FileUploadField';
import { FormTextField } from '@/components/form/fields';
import { FormSection } from '@/components/form/FormSection';
import { PhoneListField } from '@/components/form/PhoneListField';
import { useSubmitBlocked } from '@/components/form/use-hydrated';
import { formatPhone } from '@/lib/phone';
import { t } from '@/lib/strings/en';
import { companyProfileSchema, type CompanyProfileInput } from '@/lib/validation/document';
import type { CompanyProfileDto } from '@/server/services/company-profile.service';
import { saveCompanyProfileAction } from './actions';

const S = t.companyProfile;

function toFormValues(p: CompanyProfileDto | null): CompanyProfileInput {
  return {
    name: p?.name ?? t.app.name,
    addressLine: p?.addressLine ?? '',
    phones: (p?.phones ?? []).map((number, i) => ({
      number: formatPhone(number),
      label: 'OFFICE',
      isPrimary: i === 0,
    })),
    email: p?.email ?? '',
    website: p?.website ?? '',
    vatNo: p?.vatNo ?? '',
    bankDetails: p?.bankDetails ?? '',
    defaultTerms: p?.defaultTerms ?? '',
    footer: p?.footer ?? '',
    logoFileId: p?.logoFileId ?? '',
  };
}

/** The letterhead printed on every document. One record: saving replaces it. */
export function CompanyProfileForm({ profile }: { profile: CompanyProfileDto | null }) {
  const router = useRouter();
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<CompanyProfileInput>({
    resolver: zodResolver(companyProfileSchema) as unknown as Resolver<CompanyProfileInput>,
    defaultValues: toFormValues(profile),
    mode: 'onTouched',
  });
  const { control, formState, setValue, setError: setFieldError } = form;
  const submitBlocked = useSubmitBlocked(formState, !!profile);

  const onSubmit = form.handleSubmit(async () => {
    setError(null);
    const res = await saveCompanyProfileAction(form.getValues());
    if (!res.ok) return setError(applyActionErrors(res, setFieldError));
    notify.success(S.saved);
    router.refresh();
  });

  return (
    <Box component="form" method="post" onSubmit={onSubmit} noValidate>
      <Stack spacing={2.5}>
        {error ? <Alert severity="error">{error}</Alert> : null}
        <Alert severity="info">{S.issuedNote}</Alert>

        <FormSection title={S.sections.company}>
          <FormTextField control={control} name="name" label={S.f.name} required />
          <FormTextField control={control} name="vatNo" label={S.f.vatNo} />
          <Box className="span-all">
            <FormTextField control={control} name="addressLine" label={S.f.addressLine} />
          </Box>
          <Box className="span-all">
            <FileUploadField
              control={control}
              name="logoFileId"
              label={S.f.logo}
              purpose="LETTERHEAD_LOGO"
              helperText={S.logoHelp}
            />
          </Box>
        </FormSection>

        <FormSection title={S.sections.contact}>
          <Box className="span-all">
            <PhoneListField
              control={control}
              name="phones"
              setValue={setValue}
              label={S.f.phones}
            />
          </Box>
          <FormTextField control={control} name="email" label={S.f.email} type="email" />
          <FormTextField control={control} name="website" label={S.f.website} />
        </FormSection>

        <FormSection title={S.sections.printed} subtitle={S.sections.printedSub} columns={1}>
          <FormTextField
            control={control}
            name="bankDetails"
            label={S.f.bankDetails}
            multiline
            minRows={3}
          />
          <FormTextField
            control={control}
            name="defaultTerms"
            label={S.f.defaultTerms}
            multiline
            minRows={4}
          />
          <FormTextField control={control} name="footer" label={S.f.footer} />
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
            type="submit"
            variant="contained"
            loading={formState.isSubmitting}
            disabled={submitBlocked}
          >
            {t.common.save}
          </Button>
        </Box>
      </Stack>
    </Box>
  );
}
