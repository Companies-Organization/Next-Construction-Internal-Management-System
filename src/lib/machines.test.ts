import { describe, expect, it } from 'vitest';
import { allowedNextStatuses, isInService, MACHINE_STATUSES } from './machines';

describe('machine status rules', () => {
  it('lets working machines break, go for repair, go missing or be disposed', () => {
    expect(allowedNextStatuses('WORKING')).toEqual([
      'UNDER_REPAIR',
      'BROKEN',
      'MISSING',
      'DISPOSED',
    ]);
  });
  it('ends a missing machine as found (working/broken) or lost', () => {
    expect(allowedNextStatuses('MISSING')).toEqual(['WORKING', 'BROKEN', 'LOST']);
  });
  it('treats Lost and Disposed as final', () => {
    expect(allowedNextStatuses('LOST')).toEqual([]);
    expect(allowedNextStatuses('DISPOSED')).toEqual([]);
  });
  it('never allows a change to the same status', () => {
    for (const s of MACHINE_STATUSES) expect(allowedNextStatuses(s)).not.toContain(s);
  });
  it('only in-service machines can be moved or serviced', () => {
    expect(MACHINE_STATUSES.filter(isInService)).toEqual(['WORKING', 'UNDER_REPAIR', 'BROKEN']);
  });
});
