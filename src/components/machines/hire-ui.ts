import type { StatusTone } from '@/components/feedback/StatusChip';
import { t } from '@/lib/strings/en';
import type { HireRow } from '@/server/services/machine-hire.service';

/** Where a hire stands: still on site, returned, or voided. */
export type HireState = 'OPEN' | 'RETURNED' | 'VOIDED';
export const hireState = (h: Pick<HireRow, 'status' | 'returnedOn'>): HireState =>
  h.status === 'VOIDED' ? 'VOIDED' : h.returnedOn ? 'RETURNED' : 'OPEN';

export const HIRE_STATE_TONE: Record<HireState, StatusTone> = {
  OPEN: 'primary',
  RETURNED: 'success',
  VOIDED: 'neutral',
};

export const hireStateLabel = (h: Pick<HireRow, 'status' | 'returnedOn'>): string =>
  t.machineHires.states[hireState(h)] ?? '';
