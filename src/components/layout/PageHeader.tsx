import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';

/** Page title row: title (+ optional subtitle) on the left, actions on the right; wraps on phones. */
export function PageHeader({
  title,
  subtitle,
  actions,
  hideSubtitleOnPhone,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  /** List pages drop the description on phones to make room for rows. */
  hideSubtitleOnPhone?: boolean;
}) {
  return (
    <Box
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 2,
        mb: 2.5,
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="h4" component="h1">
          {title}
        </Typography>
        {subtitle ? (
          <Typography
            variant="body1"
            color="text.secondary"
            sx={{ mt: 0.25, display: { xs: hideSubtitleOnPhone ? 'none' : 'block', sm: 'block' } }}
          >
            {subtitle}
          </Typography>
        ) : null}
      </Box>
      {actions ? <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>{actions}</Box> : null}
    </Box>
  );
}
