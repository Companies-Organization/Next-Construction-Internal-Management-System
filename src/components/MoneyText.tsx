import Box from '@mui/material/Box';
import { formatLkr } from '@/lib/money';

/** An LKR amount, right-aligned digits, never wrapping. */
export function MoneyText({
  value,
  color,
  strike,
}: {
  value: string | null | undefined;
  color?: string;
  strike?: boolean;
}) {
  return (
    <Box
      component="span"
      sx={{
        whiteSpace: 'nowrap',
        fontVariantNumeric: 'tabular-nums',
        color,
        textDecoration: strike ? 'line-through' : undefined,
      }}
    >
      {value ? formatLkr(value) : '—'}
    </Box>
  );
}
