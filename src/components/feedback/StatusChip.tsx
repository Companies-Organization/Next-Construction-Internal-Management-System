import Chip from '@mui/material/Chip';

export type StatusTone = 'success' | 'error' | 'warning' | 'primary' | 'neutral';

const TONES: Record<StatusTone, { bg: string; fg: string }> = {
  success: { bg: 'success.lighter', fg: 'success.dark' },
  error: { bg: 'error.lighter', fg: 'error.dark' },
  warning: { bg: 'warning.lighter', fg: 'warning.dark' },
  primary: { bg: 'primary.lighter', fg: 'primary.dark' },
  neutral: { bg: 'grey50', fg: 'text.secondary' },
};

/** Small tinted pill for a record's status (Active, Disabled, Pending…). */
export function StatusChip({ label, tone }: { label: string; tone: StatusTone }) {
  const c = TONES[tone];
  return <Chip size="small" label={label} sx={{ bgcolor: c.bg, color: c.fg }} />;
}
