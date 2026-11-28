'use client';
import ArrowBack from '@mui/icons-material/ArrowBack';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { StatusChip } from '@/components/feedback/StatusChip';
import { LinkButton } from '@/components/LinkButton';
import { PlanPanel } from '@/components/site-work/PlanPanel';
import { ProgressPanel } from '@/components/site-work/ProgressPanel';
import { formatDate } from '@/lib/format';
import { SITE_STATUS_TONE } from '@/lib/site-ui';
import { t } from '@/lib/strings/en';
import type { PlanTaskView } from '@/server/services/site-plan.service';
import type { ProgressView } from '@/server/services/site-progress.service';
import type { MySite } from '@/server/services/site-work.service';

const M = t.mySites;
type TabKey = 'plan' | 'progress';

/** One supervised site: the plan (tick tasks done) and the daily progress. No money, no admin. */
export function MySiteView({
  site,
  tasks,
  progress,
  today,
}: {
  site: MySite;
  tasks: PlanTaskView[];
  progress: ProgressView[];
  today: string;
}) {
  const [tab, setTab] = useState<TabKey>('plan');
  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Box>
        <LinkButton href="/my-sites" size="small" startIcon={<ArrowBack />}>
          {M.back}
        </LinkButton>
      </Box>
      <Card>
        <Box sx={{ p: 2.5 }}>
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography variant="h4" component="h1">
              {site.name}
            </Typography>
            <StatusChip
              label={t.sites.statuses[site.status]}
              tone={SITE_STATUS_TONE[site.status]}
            />
          </Box>
          <Typography color="text.secondary" sx={{ mt: 0.5 }}>
            {site.siteNo} · {M.client}: {site.clientName} · {site.addressLine}, {site.city}
          </Typography>
          {site.startDate || site.expectedEndDate ? (
            <Typography variant="body2" color="text.secondary">
              {M.dates}: {formatDate(site.startDate) || t.common.notSet} –{' '}
              {formatDate(site.expectedEndDate) || t.common.notSet}
            </Typography>
          ) : null}
        </Box>
        <Tabs
          value={tab}
          onChange={(_e, v: TabKey) => setTab(v)}
          variant="scrollable"
          allowScrollButtonsMobile
          sx={{ px: 2, borderTop: 1, borderColor: 'divider' }}
        >
          <Tab value="plan" label={`${M.tabs.plan} (${tasks.length})`} />
          <Tab value="progress" label={`${M.tabs.progress} (${progress.length})`} />
        </Tabs>
      </Card>

      {tab === 'plan' ? (
        <PlanPanel
          siteId={site.id}
          siteStart={site.startDate}
          siteEnd={site.expectedEndDate}
          today={today}
          tasks={tasks}
          canEdit={false}
        />
      ) : (
        <ProgressPanel siteId={site.id} today={today} records={progress} canDelete={false} />
      )}
    </Box>
  );
}
