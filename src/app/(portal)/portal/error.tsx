'use client';
import Refresh from '@mui/icons-material/Refresh';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import { useEffect } from 'react';
import { t } from '@/lib/strings/en';

/** A portal page failed: offer a retry. */
export default function PortalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error('[portal-error]', error);
  }, [error]);
  return (
    <Card role="alert" sx={{ p: { xs: 3, sm: 5 }, textAlign: 'center' }}>
      <Typography variant="h4" component="h1" gutterBottom>
        {t.errors.title}
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        {t.portal.errorBody}
      </Typography>
      <Button variant="contained" startIcon={<Refresh />} onClick={() => retry()}>
        {t.errors.retry}
      </Button>
    </Card>
  );
}
