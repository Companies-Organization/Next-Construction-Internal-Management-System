import LockOutlined from '@mui/icons-material/LockOutlined';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { Metadata } from 'next';
import { LinkButton } from '@/components/LinkButton';
import { t } from '@/lib/strings/en';

export const metadata: Metadata = { title: t.forbidden.title };

/** Shown with HTTP 403 when `forbidden()` is called (a role may not open this page). */
export default function Forbidden() {
  return (
    <Box
      component="main"
      sx={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', p: 2, textAlign: 'center' }}
    >
      <Box>
        <LockOutlined sx={{ fontSize: 44, color: 'text.secondary', mb: 1 }} aria-hidden />
        <Typography variant="h2" component="h1" gutterBottom>
          {t.forbidden.title}
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          {t.forbidden.body}
        </Typography>
        <LinkButton href="/dashboard" variant="contained">
          {t.common.backToDashboard}
        </LinkButton>
      </Box>
    </Box>
  );
}
