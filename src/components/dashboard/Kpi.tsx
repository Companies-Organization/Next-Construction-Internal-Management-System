import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Link from 'next/link';
import type { ReactNode } from 'react';

/** One figure on a dashboard: label, big value, one line of detail. A link when `href` is set. */
export function Kpi({
  label,
  value,
  hint,
  href,
  color,
}: {
  label: string;
  value: ReactNode;
  hint: string;
  href?: string;
  color?: string;
}) {
  const link = href
    ? {
        component: Link,
        href,
        sx: {
          color: 'inherit',
          textDecoration: 'none',
          '&:hover': { bgcolor: 'grey50' },
          '&:focus-visible': { outline: 2, outlineColor: 'primary.main', outlineOffset: -2 },
        },
      }
    : null;
  return (
    <Box
      {...(link ? { component: link.component, href: link.href } : {})}
      sx={{ p: 2.5, bgcolor: 'background.paper', ...(link?.sx ?? {}) }}
    >
      <Typography variant="subtitle1" component="h2">
        {label}
      </Typography>
      <Typography sx={{ fontSize: '1.75rem', fontWeight: 500, mt: 1.5, lineHeight: 1.2, color }}>
        {value}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
        {hint}
      </Typography>
    </Box>
  );
}

/** The card of figures: 1, 2 or 3 columns with hairlines between them. */
export const kpiGridSx = {
  display: 'grid',
  gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' },
  gap: '1px',
  bgcolor: 'divider',
} as const;
