'use client';
import FactCheckOutlined from '@mui/icons-material/FactCheckOutlined';
import Button from '@mui/material/Button';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormLabel from '@mui/material/FormLabel';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { PdfViewerDialog } from '@/components/documents/PdfViewer';
import { FormDialog } from '@/components/form/FormDialog';
import { FormDateField } from '@/components/form/more-fields';
import { t } from '@/lib/strings/en';
import { auditPeriodSchema, type AuditPeriodInput } from '@/lib/validation/site-audit';

const A = t.siteAudit;

type Scope = 'whole' | 'range';

/** Asks for the period (whole project or from–to), then shows the audit PDF. */
function PeriodDialog({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (query: string) => void;
}) {
  const scopeId = useId();
  const [scope, setScope] = useState<Scope>('whole');
  const form = useForm<AuditPeriodInput>({ defaultValues: { from: '', to: '' } });
  // The same rule as the server (`auditPeriodSchema`), checked here so a wrong date is shown on
  // its field and the viewer only opens for a period the server will accept.
  const onSubmit = form.handleSubmit((values) => {
    if (scope === 'whole') return onCreate('');
    const checked = auditPeriodSchema.safeParse(values);
    const empty = (['from', 'to'] as const).filter((k) => !values[k]);
    if (empty.length) {
      for (const k of empty) form.setError(k, { message: t.siteAudit.dialog.chooseDate });
      return;
    }
    if (!checked.success) {
      for (const i of checked.error.issues)
        form.setError(i.path[0] === 'from' ? 'from' : 'to', { message: i.message });
      return;
    }
    onCreate(`?from=${checked.data.from}&to=${checked.data.to}`);
  });
  const choose = (next: Scope) => {
    setScope(next);
    if (next === 'whole') form.reset({ from: '', to: '' });
  };

  return (
    <FormDialog
      open
      title={A.dialog.title}
      subtitle={A.dialog.subtitle}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={false}
      submitLabel={A.dialog.create}
    >
      <FormControl>
        <FormLabel id={scopeId}>{A.dialog.scope}</FormLabel>
        <RadioGroup
          aria-labelledby={scopeId}
          value={scope}
          onChange={(_e, v) => choose(v as Scope)}
        >
          <FormControlLabel value="whole" control={<Radio />} label={A.dialog.whole} />
          <FormControlLabel value="range" control={<Radio />} label={A.dialog.range} />
        </RadioGroup>
      </FormControl>
      {scope === 'range' ? (
        <>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <FormDateField control={form.control} name="from" label={A.dialog.from} required />
            <FormDateField control={form.control} name="to" label={A.dialog.to} required />
          </Box>
          <Typography variant="body2" color="text.secondary">
            {A.dialog.rangeHelp}
          </Typography>
        </>
      ) : null}
    </FormDialog>
  );
}

/** The "Audit report" button of a site: period dialog, then the PDF viewer (view, print, download). */
export function AuditReportButton({ siteId, siteNo }: { siteId: string; siteNo: string }) {
  const [asking, setAsking] = useState(false);
  const [src, setSrc] = useState<string | null>(null);
  return (
    <>
      <Tooltip describeChild title={A.buttonHelp}>
        <Button
          variant="outlined"
          aria-label={A.button}
          startIcon={<FactCheckOutlined />}
          onClick={() => setAsking(true)}
        >
          {A.button}
        </Button>
      </Tooltip>
      {asking ? (
        <PeriodDialog
          onClose={() => setAsking(false)}
          onCreate={(query) => {
            setAsking(false);
            setSrc(`/api/sites/${siteId}/audit-pdf${query}`);
          }}
        />
      ) : null}
      <PdfViewerDialog
        id={src ? siteId : null}
        src={src ?? undefined}
        title={A.dialog.title2(siteNo)}
        onClose={() => setSrc(null)}
      />
    </>
  );
}
