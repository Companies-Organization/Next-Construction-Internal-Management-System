import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { StatusChip, type StatusTone } from '@/components/feedback/StatusChip';
import type { TodayStatus } from '@/lib/attendance';
import { t } from '@/lib/strings/en';
import type { TodayInfo } from '@/server/services/workforce.service';

const W = t.workforce;
export const TODAY_TONE: Record<TodayStatus, StatusTone> = {
  WORKING: 'success',
  DONE_FOR_DAY: 'primary',
  ASSIGNED_NOT_IN: 'warning',
  NOT_WORKING: 'error',
  AVAILABLE: 'neutral',
};

export function todayDetail(i: TodayInfo): string {
  const site = i.siteNo ? `${i.siteNo} · ${i.siteName}` : '';
  switch (i.status) {
    case 'WORKING':
      return W.todayDetail.WORKING(site, i.checkIn ?? '');
    case 'DONE_FOR_DAY':
      return W.todayDetail.DONE_FOR_DAY(site, i.checkIn ?? '', i.checkOut ?? '');
    case 'ASSIGNED_NOT_IN':
      return W.todayDetail.ASSIGNED_NOT_IN(site);
    case 'NOT_WORKING':
      return W.todayDetail.NOT_WORKING(site);
    case 'AVAILABLE':
      return W.todayDetail.AVAILABLE;
  }
}

/** Today's status chip, with the site / times underneath when asked. */
export function TodayChip({ info, showSite = true }: { info: TodayInfo; showSite?: boolean }) {
  return (
    <Box>
      <StatusChip label={W.todayStatuses[info.status]} tone={TODAY_TONE[info.status]} />
      {showSite && info.status !== 'AVAILABLE' ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25, maxWidth: 260 }} noWrap>
          {todayDetail(info)}
        </Typography>
      ) : info.status === 'WORKING' && info.checkIn ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
          {W.sheet.checkIn} {info.checkIn}
        </Typography>
      ) : null}
    </Box>
  );
}
