'use client';
import CloseIcon from '@mui/icons-material/Close';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Drawer from '@mui/material/Drawer';
import Chip from '@mui/material/Chip';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import Popover from '@mui/material/Popover';
import Typography from '@mui/material/Typography';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import dayjs from 'dayjs';
import { useState } from 'react';
import { t } from '@/lib/strings/en';

export interface FilterDef {
  /** Column filter id sent to the server. */
  id: string;
  label: string;
  /** 'dateRange' shows From / To pickers; values are sent as "from:YYYY-MM-DD" / "to:YYYY-MM-DD". */
  kind?: 'options' | 'dateRange';
  options?: { value: string; label: string }[];
}

const ISO = 'YYYY-MM-DD';
/** Reads "from:…" / "to:…" values of a date-range filter. */
export function rangeOf(values: string[] = []): { from: string; to: string } {
  const get = (p: string) => values.find((v) => v.startsWith(`${p}:`))?.slice(p.length + 1) ?? '';
  return { from: get('from'), to: get('to') };
}
/** Chip text for one date-range value. */
export function rangeChipLabel(filterLabel: string, value: string): string {
  const [part, date] = value.split(':') as [string, string];
  return `${filterLabel}: ${part === 'from' ? t.common.from : t.common.to} ${dayjs(date).format('DD/MM/YYYY')}`;
}

export type FilterState = Record<string, string[]>;

interface FilterPanelProps {
  anchorEl: HTMLElement | null;
  onClose: () => void;
  filters: FilterDef[];
  value: FilterState;
  onApply: (next: FilterState) => void;
  /** Phones: a sheet from the bottom instead of a popover. */
  sheet?: boolean;
}

/** Filter popover: a checkbox list per facet, Reset and Apply. */
export function FilterPanel(props: FilterPanelProps) {
  // Re-mount on every opening so the draft starts from the applied filters.
  return props.anchorEl ? <FilterPanelOpen {...props} anchorEl={props.anchorEl} /> : null;
}

function FilterPanelOpen({
  anchorEl,
  onClose,
  filters,
  value,
  onApply,
  sheet,
}: FilterPanelProps & { anchorEl: HTMLElement }) {
  const [draft, setDraft] = useState<FilterState>(value);

  const setRange = (id: string, part: 'from' | 'to', date: string) =>
    setDraft((d) => {
      const r = { ...rangeOf(d[id]), [part]: date };
      return {
        ...d,
        [id]: [r.from && `from:${r.from}`, r.to && `to:${r.to}`].filter(Boolean) as string[],
      };
    });

  const toggle = (id: string, v: string) =>
    setDraft((d) => {
      const cur = d[id] ?? [];
      return { ...d, [id]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] };
    });

  const body = (
    <>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          px: 2,
          py: 1.5,
          borderBottom: 1,
          borderColor: 'divider',
        }}
      >
        <Typography variant="h6" component="h2" sx={{ flex: 1 }}>
          {t.common.filter}
        </Typography>
        <IconButton
          onClick={onClose}
          aria-label={t.common.close}
          size="small"
          sx={{ border: 1, borderColor: 'divider' }}
        >
          <CloseIcon sx={{ fontSize: 16 }} />
        </IconButton>
      </Box>
      <Box
        sx={{
          maxHeight: sheet ? '55dvh' : 420,
          overflowY: 'auto',
          px: 2,
          py: 1.5,
          display: 'grid',
          gap: 2,
        }}
      >
        {filters.map((f) => {
          const selected = draft[f.id] ?? [];
          if (f.kind === 'dateRange') {
            const r = rangeOf(selected);
            return (
              <Box key={f.id} role="group" aria-label={f.label}>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 0.75 }}>
                  {f.label}
                </Typography>
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: 'auto 1fr',
                    gap: 1,
                    alignItems: 'center',
                  }}
                >
                  {(['from', 'to'] as const).flatMap((part) => [
                    <Typography key={`${part}-l`} variant="body2" sx={{ minWidth: 36 }}>
                      {part === 'from' ? t.common.from : t.common.to}
                    </Typography>,
                    <DatePicker
                      key={part}
                      value={r[part] ? dayjs(r[part]) : null}
                      onChange={(v) => {
                        // Ignore half-typed dates; only a full date or a clear changes the filter.
                        if (v === null) setRange(f.id, part, '');
                        else if (v.isValid()) setRange(f.id, part, v.format(ISO));
                      }}
                      format="DD/MM/YYYY"
                      slotProps={{
                        textField: {
                          size: 'small',
                          inputProps: {
                            'aria-label': `${f.label} ${part === 'from' ? t.common.from : t.common.to}`,
                          },
                        },
                        field: { clearable: true },
                      }}
                    />,
                  ])}
                </Box>
              </Box>
            );
          }
          return (
            <Box key={f.id} role="group" aria-label={f.label}>
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  mb: 0.5,
                }}
              >
                <Typography variant="body2" color="text.secondary">
                  {f.label}
                </Typography>
                <Chip
                  size="small"
                  variant="outlined"
                  label={t.common.selectedCount(selected.length)}
                  sx={{ borderColor: 'divider' }}
                />
              </Box>
              {(f.options ?? []).map((o) => (
                <FormControlLabel
                  key={o.value}
                  sx={{
                    display: 'flex',
                    mx: 0,
                    '& .MuiFormControlLabel-label': { fontSize: '0.875rem' },
                  }}
                  control={
                    <Checkbox
                      checked={selected.includes(o.value)}
                      onChange={() => toggle(f.id, o.value)}
                    />
                  }
                  label={o.label}
                />
              ))}
            </Box>
          );
        })}
      </Box>
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          px: 2,
          py: 1.5,
          borderTop: 1,
          borderColor: 'divider',
        }}
      >
        <Button variant="outlined" size="small" onClick={() => setDraft({})}>
          {t.common.reset}
        </Button>
        <Button variant="contained" size="small" onClick={() => onApply(draft)}>
          {t.common.apply}
        </Button>
      </Box>
    </>
  );
  const paperProps = { role: 'dialog', 'aria-label': t.common.filter };

  if (sheet) {
    return (
      <Drawer
        anchor="bottom"
        open
        onClose={onClose}
        slotProps={{ paper: { ...paperProps, sx: { borderRadius: '20px 20px 0 0' } } }}
      >
        {body}
      </Drawer>
    );
  }

  return (
    <Popover
      open
      anchorEl={anchorEl}
      onClose={onClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      slotProps={{
        paper: { ...paperProps, sx: { width: 300, maxWidth: 'calc(100vw - 32px)', mt: 1 } },
      }}
    >
      {body}
    </Popover>
  );
}
