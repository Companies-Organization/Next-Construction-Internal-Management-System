import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { LinkButton } from '@/components/LinkButton';
import { t } from '@/lib/strings/en';

export default function NotFound() {
  return (
    <Box
      component="main"
      sx={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', p: 2, textAlign: 'center' }}
    >
      <Box>
        <Typography variant="h2" component="h1" gutterBottom>
          {t.notFound.title}
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          {t.notFound.body}
        </Typography>
        <LinkButton href="/dashboard" variant="contained">
          {t.common.backToDashboard}
        </LinkButton>
      </Box>
    </Box>
  );
}
