import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';

/** Label / value pairs in a responsive grid (read-only details). */
export function DetailList({
  items,
  columns = 2,
}: {
  items: { label: string; value: ReactNode }[];
  columns?: 1 | 2 | 3;
}) {
  return (
    <Box
      component="dl"
      sx={{
        m: 0,
        display: 'grid',
        gap: 2,
        gridTemplateColumns: {
          xs: '1fr',
          sm: columns === 1 ? '1fr' : 'repeat(2, 1fr)',
          lg: `repeat(${columns}, 1fr)`,
        },
      }}
    >
      {items.map((it) => (
        <Box key={it.label} sx={{ minWidth: 0 }}>
          <Typography component="dt" variant="body2" color="text.secondary">
            {it.label}
          </Typography>
          <Typography
            component="dd"
            variant="body1"
            sx={{ m: 0, mt: 0.25, overflowWrap: 'anywhere' }}
          >
            {it.value === null || it.value === undefined || it.value === '' ? '—' : it.value}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}
