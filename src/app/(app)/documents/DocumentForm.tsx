'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import InputAdornment from '@mui/material/InputAdornment';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { DocumentTotals } from '@/components/documents/DocumentTotals';
import { LineItemsField } from '@/components/documents/LineItemsField';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { applyActionErrors } from '@/components/form/apply-action-errors';
import { FormTextField } from '@/components/form/fields';
import { FormSection } from '@/components/form/FormSection';
import {
  FormAutocompleteField,
  FormDateField,
  FormMoneyField,
} from '@/components/form/more-fields';
import { useSubmitBlocked } from '@/components/form/use-hydrated';
import { MoneyText } from '@/components/MoneyText';
import { formatDateValue } from '@/lib/format';
import type { DocumentType } from '@/lib/documents';
import { t } from '@/lib/strings/en';
import {
  documentSchema,
  updateDocumentSchema,
  type DocumentInput,
  type UpdateDocumentInput,
} from '@/lib/validation/document';
import type { DocumentDetail, DocumentFormOptions } from '@/server/services/document.service';
import { createDocumentAction, updateDocumentAction } from './actions';

const S = t.documents;
function SiteFigure({ label, value }: { label: string; value: string }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 3 }}>
      <Typography component="span">{label}</Typography>
      <Typography component="span">
        <MoneyText value={value} />
      </Typography>
    </Box>
  );
}

const NEW_ID = '00000000-0000-4000-8000-000000000000';
const EMPTY_LINE = { description: '', quantity: '', unit: '', rate: '' };

function toFormValues(
  type: DocumentType,
  doc: DocumentDetail | null,
  defaultTerms: string | null,
): UpdateDocumentInput {
  if (!doc) {
    return {
      id: NEW_ID,
      type,
      title: '',
      clientId: '',
      siteId: '',
      toBlock: '',
      issueDate: '',
      validUntil: '',
      dueDate: '',
      scope: '',
      lines: type === 'PROPOSAL' ? [] : [EMPTY_LINE],
      discount: '',
      vatPercent: '',
      notes: '',
      terms: defaultTerms ?? '',
    };
  }
  return {
    id: doc.id,
    type: doc.type,
    title: doc.title,
    clientId: doc.clientId ?? '',
    siteId: doc.siteId ?? '',
    toBlock: doc.toBlock,
    issueDate: doc.issueDate ?? '',
    validUntil: doc.validUntil ?? '',
    dueDate: doc.dueDate ?? '',
    scope: doc.scope ?? '',
    lines: doc.lines.map((l) => ({
      description: l.description,
      quantity: l.quantity.replace(/\.?0+$/, ''),
      unit: l.unit ?? '',
      rate: l.rate,
    })),
    discount: doc.discount === '0.00' ? '' : doc.discount,
    vatPercent: doc.vatPercent ?? '',
    notes: doc.notes ?? '',
    terms: doc.terms ?? '',
  };
}

/** Create a draft, or change one. Totals shown here are previews: the server works them out again. */
export function DocumentForm({
  type,
  doc,
  options,
  onDirtyChange,
}: {
  type: DocumentType;
  doc: DocumentDetail | null;
  options: DocumentFormOptions;
  /** Tells the page whether the form has unsaved changes. */
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const router = useRouter();
  const notify = useNotify();
  const [error, setError] = useState<string | null>(null);
  const isEdit = !!doc;
  const docType = doc?.type ?? type;

  const form = useForm<UpdateDocumentInput>({
    resolver: zodResolver(
      isEdit ? updateDocumentSchema : documentSchema,
    ) as unknown as Resolver<UpdateDocumentInput>,
    defaultValues: toFormValues(type, doc, options.defaultTerms),
    mode: 'onTouched',
  });
  const { control, formState, setValue, setError: setFieldError } = form;
  const submitBlocked = useSubmitBlocked(formState, isEdit);
  const [clientId, siteId] = useWatch({ control, name: ['clientId', 'siteId'] });
  const isDirty = formState.isDirty;
  useEffect(() => onDirtyChange?.(isDirty), [isDirty, onDirtyChange]);

  const sites = useMemo(
    () => options.sites.filter((s) => !clientId || s.clientId === clientId),
    [options.sites, clientId],
  );
  const fillTo = (id: string) => {
    const c = options.clients.find((x) => x.value === id);
    if (c) setValue('toBlock', c.toBlock, { shouldDirty: true, shouldValidate: true });
  };
  const onClient = (id: string) => {
    fillTo(id);
    const site = options.sites.find((s) => s.value === form.getValues('siteId'));
    if (id && site && site.clientId !== id) setValue('siteId', '', { shouldDirty: true });
  };
  const onSite = (id: string) => {
    const site = options.sites.find((s) => s.value === id);
    if (!site || site.clientId === form.getValues('clientId')) return;
    setValue('clientId', site.clientId, { shouldDirty: true });
    fillTo(site.clientId);
  };

  const onSubmit = form.handleSubmit(async () => {
    const values = form.getValues();
    setError(null);
    if (isEdit) {
      const res = await updateDocumentAction(values);
      if (!res.ok) return setError(applyActionErrors(res, setFieldError));
      notify.success(S.saved);
      form.reset(values);
      router.refresh();
    } else {
      const { id: _ignored, ...input } = values;
      const res = await createDocumentAction(input satisfies DocumentInput);
      if (!res.ok) return setError(applyActionErrors(res, setFieldError));
      notify.success(S.created);
      router.push(`/documents/${res.data.id}`);
      router.refresh();
    }
  });

  const linesError = formState.errors.lines?.message ?? formState.errors.lines?.root?.message;

  return (
    <Box component="form" method="post" onSubmit={onSubmit} noValidate>
      <Stack spacing={2.5}>
        {error ? <Alert severity="error">{error}</Alert> : null}

        <FormSection title={S.sections.to} subtitle={S.sections.toSub}>
          <FormAutocompleteField
            control={control}
            name="clientId"
            label={S.f.client}
            options={options.clients}
            placeholder={S.optionalClient}
            onValueChange={onClient}
          />
          <FormAutocompleteField
            control={control}
            name="siteId"
            label={S.f.site}
            options={sites}
            placeholder={S.noSite}
            onValueChange={onSite}
          />
          <Box className="span-all">
            <FormTextField
              control={control}
              name="toBlock"
              label={S.f.toBlock}
              helperText={S.f.toBlockHelp}
              multiline
              minRows={3}
            />
          </Box>
        </FormSection>

        <FormSection title={S.sections.details} columns={3}>
          <Box className="span-all">
            <FormTextField control={control} name="title" label={S.f.title} required />
          </Box>
          <FormDateField control={control} name="issueDate" label={S.f.issueDate} />
          {docType === 'INVOICE' ? (
            <FormDateField control={control} name="dueDate" label={S.f.dueDate} />
          ) : (
            <FormDateField control={control} name="validUntil" label={S.f.validUntil} />
          )}
        </FormSection>

        <FormSection title={S.sections.scope} columns={1}>
          <FormTextField
            control={control}
            name="scope"
            label={S.f.scope}
            helperText={S.f.scopeHelp}
            multiline
            minRows={4}
          />
        </FormSection>

        <FormSection title={S.sections.lines} columns={1}>
          <LineItemsField
            control={control}
            minLines={docType === 'PROPOSAL' ? 0 : 1}
            error={linesError}
          />
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <FormMoneyField control={control} name="discount" label={S.f.discount} />
            <FormTextField
              control={control}
              name="vatPercent"
              label={S.f.vatPercent}
              inputMode="decimal"
              slotProps={{
                input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
              }}
            />
          </Box>
          <DocumentTotals control={control} />
          {doc?.site && doc.siteId === siteId ? (
            <Box className="span-all" sx={{ justifySelf: 'end', minWidth: 280 }}>
              <SiteFigure label={S.f.received} value={doc.site.received} />
              <SiteFigure label={S.f.balance} value={doc.site.outstanding} />
              <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'right' }}>
                {S.asAt(formatDateValue(doc.asAt))}
              </Typography>
            </Box>
          ) : null}
        </FormSection>

        <FormSection title={S.sections.notes} columns={1}>
          <FormTextField control={control} name="notes" label={S.f.notes} multiline minRows={2} />
          <FormTextField control={control} name="terms" label={S.f.terms} multiline minRows={4} />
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
            {S.save}
          </Button>
        </Box>
      </Stack>
    </Box>
  );
}
