import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import { LinkButton } from '@/components/LinkButton';
import { t } from '@/lib/strings/en';

export default function PortalNotFound() {
  return (
    <Card sx={{ p: { xs: 3, sm: 5 }, textAlign: 'center' }}>
      <Typography variant="h4" component="h1" gutterBottom>
        {t.portal.notFoundTitle}
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        {t.portal.notFoundBody}
      </Typography>
      <LinkButton href="/portal" variant="contained">
        {t.portal.back}
      </LinkButton>
    </Card>
  );
}
