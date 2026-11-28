'use client';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import MuiLink from '@mui/material/Link';
import Typography from '@mui/material/Typography';
import Link from 'next/link';
import { EmptyState } from '@/components/feedback/EmptyState';
import { StatusChip } from '@/components/feedback/StatusChip';
import { MachineThumb } from '@/components/MachineThumb';
import { formatDate } from '@/lib/format';
import { MACHINE_STATUS_TONE } from '@/lib/site-ui';
import { t } from '@/lib/strings/en';
import type { MachineRow } from '@/server/services/machine.service';

const M = t.machines;

/** Machines currently on the site, with status and service reminders. */
export function SiteMachines({ machines }: { machines: MachineRow[] }) {
  return (
    <Card>
      <Box sx={{ px: 2.5, py: 1.75, borderBottom: 1, borderColor: 'divider' }}>
        <Typography variant="h6" component="h2">
          {M.siteCard.title} ({machines.length})
        </Typography>
      </Box>
      {machines.some((m) => m.waitingToReturn) ? (
        <Alert severity="warning" sx={{ m: 2, mb: 0 }}>
          {M.siteCard.waiting}
        </Alert>
      ) : null}
      {machines.length ? (
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {machines.map((m) => (
            <Box
              component="li"
              key={m.id}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                px: 2.5,
                py: 1.25,
                borderBottom: 1,
                borderColor: 'divider',
                '&:last-of-type': { borderBottom: 0 },
              }}
            >
              <MachineThumb photoFileId={m.photoFileId} size={36} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <MuiLink
                  component={Link}
                  href={`/machines/${m.id}`}
                  underline="hover"
                  sx={{ fontWeight: 500 }}
                >
                  {m.name}
                </MuiLink>
                <Typography variant="body2" color="text.secondary" noWrap>
                  {[
                    m.machineNo,
                    m.categoryName,
                    m.nextServiceDate
                      ? `${M.fields.nextService}: ${formatDate(m.nextServiceDate)}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', gap: 0.5 }}>
                <StatusChip label={M.statuses[m.status]} tone={MACHINE_STATUS_TONE[m.status]} />
                {m.serviceDue ? <StatusChip label={M.serviceDue} tone="warning" /> : null}
                {m.waitingToReturn ? <StatusChip label={M.waitingToReturn} tone="warning" /> : null}
              </Box>
            </Box>
          ))}
        </Box>
      ) : (
        <EmptyState title={M.siteCard.empty} />
      )}
    </Card>
  );
}
