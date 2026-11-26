import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Skeleton from '@mui/material/Skeleton';
import { t } from '@/lib/strings/en';

/** Shown at once while a page's data loads (streaming), so navigation feels instant. */
export default function Loading() {
  return (
    <Box
      role="status"
      aria-live="polite"
      aria-label={t.errors.loading}
      sx={{ display: 'grid', gap: 2.5 }}
    >
      <Box>
        <Skeleton variant="text" width={260} height={44} />
        <Skeleton variant="text" width={380} />
      </Box>
      <Card sx={{ p: 2.5, display: 'grid', gap: 1.5 }}>
        <Skeleton variant="rounded" height={40} />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} variant="rounded" height={52} />
        ))}
      </Card>
    </Box>
  );
}
