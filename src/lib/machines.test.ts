import { describe, expect, it } from 'vitest';
import {
  allowedNextStatuses,
  fromLocationChoice,
  isInService,
  isWaitingToReturn,
  locationChoice,
  locationOptions,
  MACHINE_STATUSES,
  siteOnDate,
  sitesVisitedBy,
} from './machines';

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

describe('which site a repair can be charged to', () => {
  // Newest first, as the service returns them.
  const moves = [
    { movedOn: '2026-01-20', toSiteId: 'B' },
    { movedOn: '2026-01-10', toSiteId: null }, // back to the store the same day
    { movedOn: '2026-01-10', toSiteId: 'A' },
    { movedOn: '2026-01-01', toSiteId: null },
  ];

  it('offers every site the machine had been on by that date', () => {
    expect(sitesVisitedBy(moves, '2026-01-10')).toEqual(['A']);
    expect(sitesVisitedBy(moves, '2026-01-25')).toEqual(['B', 'A']);
  });
  it('offers nothing before the machine reached any site', () => {
    expect(sitesVisitedBy(moves, '2026-01-05')).toEqual([]);
  });
  it('suggests where the machine ended that day, or nothing for the store', () => {
    expect(siteOnDate(moves, '2026-01-10')).toBeNull();
    expect(siteOnDate(moves, '2026-01-15')).toBeNull();
    expect(siteOnDate(moves, '2026-01-20')).toBe('B');
    expect(siteOnDate(moves, '2025-12-31')).toBeNull();
  });
});

describe('one location list', () => {
  it('turns the store or a site into one choice', () => {
    expect(locationChoice('STORE', null)).toBe('STORE');
    expect(locationChoice('STORE', '')).toBe('STORE');
    expect(locationChoice('SITE', 'abc')).toBe('abc');
    expect(locationChoice('SITE', '')).toBe('');
    expect(locationChoice(undefined, '')).toBe('');
  });

  it('turns a choice back into a location', () => {
    expect(fromLocationChoice('STORE')).toEqual({ type: 'STORE', siteId: '' });
    expect(fromLocationChoice('abc')).toEqual({ type: 'SITE', siteId: 'abc' });
    expect(fromLocationChoice('')).toEqual({ type: 'SITE', siteId: '' });
  });
});

describe('waiting to return', () => {
  const at = (siteStatus: string | null, status = 'WORKING' as const) => ({
    locationType: siteStatus ? ('SITE' as const) : ('STORE' as const),
    status,
    siteStatus,
  });

  it('is a machine still on a completed or cancelled site', () => {
    expect(isWaitingToReturn(at('COMPLETED'))).toBe(true);
    expect(isWaitingToReturn(at('CANCELLED'))).toBe(true);
    expect(isWaitingToReturn({ ...at('COMPLETED'), status: 'BROKEN' })).toBe(true);
    expect(isWaitingToReturn({ ...at('COMPLETED'), status: 'UNDER_REPAIR' })).toBe(true);
  });

  it('is not a machine on an ongoing site or in the store', () => {
    for (const s of ['NOT_STARTED', 'IN_PROGRESS', 'ON_HOLD'])
      expect(isWaitingToReturn(at(s))).toBe(false);
    expect(isWaitingToReturn(at(null))).toBe(false);
  });

  it('is not a missing, lost or disposed machine (it cannot be brought back)', () => {
    for (const status of ['MISSING', 'LOST', 'DISPOSED'] as const)
      expect(isWaitingToReturn({ ...at('COMPLETED'), status })).toBe(false);
  });
});

describe('location list options', () => {
  const sites = [
    { value: 's1', label: 'SITE-0001 · A' },
    { value: 's2', label: 'SITE-0002 · B' },
  ];

  it('puts the store first, then the sites', () => {
    expect(locationOptions('Main store', sites).map((o) => [o.value, o.group])).toEqual([
      ['STORE', 'store'],
      ['s1', 'sites'],
      ['s2', 'sites'],
    ]);
  });

  it('leaves out the store when the machine is already there', () => {
    const out = locationOptions('Main store', sites, locationChoice('STORE', null));
    expect(out.map((o) => o.value)).toEqual(['s1', 's2']);
  });

  it('leaves out the site the machine is on', () => {
    const out = locationOptions('Main store', sites, locationChoice('SITE', 's2'));
    expect(out.map((o) => o.value)).toEqual(['STORE', 's1']);
  });
});
