'use client';
import ErrorOutline from '@mui/icons-material/ErrorOutline';
import Refresh from '@mui/icons-material/Refresh';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import { useEffect } from 'react';
import { LinkButton } from '@/components/LinkButton';
import { t } from '@/lib/strings/en';

const E = t.errors;

/** A page inside the app failed: the menu stays usable, the page offers a retry. */
export default function AppError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    // Server errors are logged on the server (instrumentation.ts); this covers the browser side.
    console.error('[page-error]', error);
  }, [error]);
  return (
    <Card role="alert" sx={{ p: { xs: 3, sm: 5 }, textAlign: 'center' }}>
      <ErrorOutline sx={{ fontSize: 44, color: 'error.main', mb: 1 }} aria-hidden />
      <Typography variant="h4" component="h1" gutterBottom>
        {E.title}
      </Typography>
      <Typography color="text.secondary" sx={{ maxWidth: 520, mx: 'auto', mb: 3 }}>
        {E.body}
      </Typography>
      <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center', flexWrap: 'wrap' }}>
        <Button variant="contained" startIcon={<Refresh />} onClick={() => retry()}>
          {E.retry}
        </Button>
        <LinkButton href="/dashboard" variant="outlined">
          {t.common.backToDashboard}
        </LinkButton>
      </Box>
      {error.digest ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 3 }}>
          {E.reference(error.digest)}
        </Typography>
      ) : null}
    </Card>
  );
}
