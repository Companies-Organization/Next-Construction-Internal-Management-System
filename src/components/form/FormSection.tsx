import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';

/** A titled card holding a group of form fields in a responsive grid. */
export function FormSection({
  title,
  subtitle,
  columns = 2,
  children,
}: {
  title: string;
  subtitle?: string;
  columns?: 1 | 2 | 3;
  children: ReactNode;
}) {
  return (
    <Card component="section">
      <Box sx={{ px: 2.5, py: 2, borderBottom: 1, borderColor: 'divider' }}>
        <Typography variant="h6" component="h2">
          {title}
        </Typography>
        {subtitle ? (
          <Typography variant="body2" color="text.secondary">
            {subtitle}
          </Typography>
        ) : null}
      </Box>
      <Box
        sx={{
          p: 2.5,
          display: 'grid',
          gap: 2,
          gridTemplateColumns: {
            xs: '1fr',
            sm: columns === 1 ? '1fr' : 'repeat(2, 1fr)',
            lg: `repeat(${columns}, 1fr)`,
          },
          '& > .span-all': { gridColumn: '1 / -1' },
        }}
      >
        {children}
      </Box>
    </Card>
  );
}
