import type { StatusTone } from '@/components/feedback/StatusChip';
import type { MachineStatus } from './machines';
import type { SiteStatus, StageStatus } from './sites';

export const SITE_STATUS_TONE: Record<SiteStatus, StatusTone> = {
  NOT_STARTED: 'neutral',
  IN_PROGRESS: 'primary',
  ON_HOLD: 'warning',
  COMPLETED: 'success',
  CANCELLED: 'error',
};

export const STAGE_STATUS_TONE: Record<StageStatus, StatusTone> = {
  PENDING: 'neutral',
  PARTLY_PAID: 'warning',
  PAID: 'success',
  OVERDUE: 'error',
};

export const MACHINE_STATUS_TONE: Record<MachineStatus, StatusTone> = {
  WORKING: 'success',
  UNDER_REPAIR: 'warning',
  BROKEN: 'error',
  MISSING: 'error',
  LOST: 'neutral',
  DISPOSED: 'neutral',
};
