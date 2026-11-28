import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import type { StatusTone } from '@/components/feedback/StatusChip';
import type { LinePayStatus, PayRunStatus } from '@/lib/payroll';
import type { PaymentStatus } from '@/lib/sites';

export const PAY_TONE: Record<LinePayStatus, StatusTone> = {
  UNPAID: 'warning',
  PARTLY_PAID: 'primary',
  PAID: 'success',
};
export const RUN_TONE: Record<PayRunStatus, StatusTone> = {
  ACTIVE: 'primary',
  CANCELLED: 'neutral',
};
export const PAYMENT_TONE: Record<PaymentStatus, StatusTone> = {
  RECORDED: 'success',
  VOIDED: 'neutral',
};

/** Same compact table look as the attendance tables. */
export const payTableSx = {
  '& th': { bgcolor: 'tableHead', fontWeight: 500 },
  '& td, & th': { py: 1.1, whiteSpace: 'nowrap' },
} as const;

/** One figure in a strip of figures (strip = grid with 1px gaps on a divider background). */
export function Stat({
  label,
  value,
  color,
  hint,
}: {
  label: string;
  value: ReactNode;
  color?: string;
  hint?: string;
}) {
  return (
    <Box sx={{ p: 2, bgcolor: 'background.paper', minWidth: 0 }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography sx={{ fontSize: '1.25rem', fontWeight: 500, mt: 0.5, color }} noWrap>
        {value}
      </Typography>
      {hint ? (
        <Typography variant="body2" color="text.secondary">
          {hint}
        </Typography>
      ) : null}
    </Box>
  );
}

export function StatStrip({ columns, children }: { columns: number; children: ReactNode }) {
  // The last figure stretches to fill its row, so no empty cell shows when the strip wraps.
  const lastSpan = (perRow: number) =>
    columns % perRow === 0 ? 'auto' : `span ${perRow - (columns % perRow) + 1}`;
  const md = Math.min(columns, 3);
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: 'repeat(2, 1fr)',
          md: `repeat(${md}, 1fr)`,
          xl: `repeat(${columns}, 1fr)`,
        },
        '& > :last-child': {
          gridColumn: { xs: lastSpan(2), md: lastSpan(md), xl: 'auto' },
        },
        gap: '1px',
        bgcolor: 'divider',
        borderBottom: 1,
        borderColor: 'divider',
      }}
    >
      {children}
    </Box>
  );
}

/** Card title row with optional actions on the right. */
export function CardTitle({ title, actions }: { title: string; actions?: ReactNode }) {
  return (
    <Box
      sx={{
        px: 2.5,
        py: 2,
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        flexWrap: 'wrap',
        borderBottom: 1,
        borderColor: 'divider',
      }}
    >
      <Typography variant="h6" component="h2" sx={{ flex: 1 }}>
        {title}
      </Typography>
      {actions}
    </Box>
  );
}
