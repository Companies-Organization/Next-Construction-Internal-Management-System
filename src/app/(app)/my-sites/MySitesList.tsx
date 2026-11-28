'use client';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardActionArea from '@mui/material/CardActionArea';
import Typography from '@mui/material/Typography';
import Link from 'next/link';
import { EmptyState } from '@/components/feedback/EmptyState';
import { StatusChip } from '@/components/feedback/StatusChip';
import { PageHeader } from '@/components/layout/PageHeader';
import { formatDate } from '@/lib/format';
import { SITE_STATUS_TONE } from '@/lib/site-ui';
import { t } from '@/lib/strings/en';
import type { MySite } from '@/server/services/site-work.service';

const M = t.mySites;

/** The sites a supervisor looks after: one card each. */
export function MySitesList({ sites }: { sites: MySite[] }) {
  return (
    <>
      <PageHeader title={M.title} subtitle={M.subtitle} />
      {sites.length === 0 ? (
        <Card>
          <EmptyState title={M.empty} />
        </Card>
      ) : (
        <Box sx={{ display: 'grid', gap: 2 }}>
          {sites.map((s) => (
            <Card key={s.id}>
              <CardActionArea component={Link} href={`/my-sites/${s.id}`} sx={{ p: 2.5 }}>
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Typography variant="h6" component="h2">
                    {s.name}
                  </Typography>
                  <StatusChip
                    label={t.sites.statuses[s.status]}
                    tone={SITE_STATUS_TONE[s.status]}
                  />
                </Box>
                <Typography variant="body2" color="text.secondary">
                  {s.siteNo} · {s.clientName} · {s.addressLine}, {s.city}
                </Typography>
                {s.startDate || s.expectedEndDate ? (
                  <Typography variant="body2" color="text.secondary">
                    {M.dates}: {formatDate(s.startDate) || t.common.notSet} –{' '}
                    {formatDate(s.expectedEndDate) || t.common.notSet}
                  </Typography>
                ) : null}
                <Box sx={{ mt: 1.25, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  <StatusChip label={M.tasksToday(s.tasksToday)} tone="primary" />
                  <StatusChip
                    label={s.progressToday ? M.progressToday : M.progressMissing}
                    tone={s.progressToday ? 'success' : 'warning'}
                  />
                </Box>
              </CardActionArea>
            </Card>
          ))}
        </Box>
      )}
    </>
  );
}
