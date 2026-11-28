'use client';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { formatDateTime, formatDateValue } from '@/lib/format';
import { t } from '@/lib/strings/en';
import type { HistoryEntry } from '@/server/services/audit.service';

function defaultShow(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? t.common.yes : t.common.no;
  return formatDateValue(String(v));
}

/**
 * Audit history as a vertical timeline: action, when, who, and each changed field
 * as old → new. The page supplies field labels and any special value formatting.
 */
export function HistoryTimeline({
  history,
  fieldLabel,
  formatValue,
}: {
  history: HistoryEntry[];
  fieldLabel: (field: string) => string;
  /** Return a string to override the default display of a value, or undefined. */
  formatValue?: (field: string, value: unknown) => string | undefined;
}) {
  const show = (field: string, v: unknown) =>
    v === null || v === undefined || v === '' ? '—' : (formatValue?.(field, v) ?? defaultShow(v));

  if (!history.length) return <Typography color="text.secondary">{t.history.empty}</Typography>;
  return (
    <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0 }}>
      {history.map((h, i) => (
        <Box component="li" key={h.id} sx={{ display: 'flex', gap: 2, pb: 2.5 }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <Box
              sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: 'primary.main', mt: 0.75 }}
            />
            {i < history.length - 1 ? (
              <Box sx={{ flex: 1, width: 2, bgcolor: 'divider', mt: 0.5 }} />
            ) : null}
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="body1" sx={{ fontWeight: 500 }}>
              {t.history.actions[h.action] ?? h.action}
              <Typography component="span" variant="body2" color="text.secondary" sx={{ ml: 1 }}>
                {formatDateTime(h.at)} · {h.userName ?? t.history.system}
              </Typography>
            </Typography>
            {h.changes.length ? (
              <Box component="ul" sx={{ m: 0, mt: 0.75, pl: 2.25, display: 'grid', gap: 0.25 }}>
                {h.changes.map((c) => (
                  <Typography component="li" variant="body2" key={c.field}>
                    <strong>{fieldLabel(c.field)}:</strong>{' '}
                    <Box
                      component="span"
                      sx={{ color: 'text.secondary', textDecoration: 'line-through' }}
                    >
                      {show(c.field, c.from)}
                    </Box>{' '}
                    → {show(c.field, c.to)}
                  </Typography>
                ))}
              </Box>
            ) : null}
          </Box>
        </Box>
      ))}
    </Box>
  );
}
