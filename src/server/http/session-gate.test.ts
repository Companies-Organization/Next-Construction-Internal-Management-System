import { describe, expect, it } from 'vitest';
import { expiredTokenAction, markSessionEnded } from './session-gate';

const params = (q: string) => new URLSearchParams(q);

describe('a page request with an expired access token', () => {
  it('refreshes the session for a page view', () => {
    expect(expiredTokenAction('GET', params(''))).toBe('refresh');
  });
  it('refreshes the session for a form submit (server action)', () => {
    expect(expiredTokenAction('POST', params(''))).toBe('refresh');
  });
  it('lets a submit through once the sign-in is known to have ended (no redirect loop)', () => {
    expect(expiredTokenAction('POST', params('session=ended'))).toBe('pass');
  });
  it('never lets the marker open a page', () => {
    expect(expiredTokenAction('GET', params('session=ended'))).toBe('refresh');
    expect(expiredTokenAction('HEAD', params('session=ended'))).toBe('refresh');
  });
});

describe('markSessionEnded', () => {
  it('adds the marker and keeps the existing query', () => {
    expect(markSessionEnded('/payroll/new')).toBe('/payroll/new?session=ended');
    expect(markSessionEnded('/sites?tab=costs')).toBe('/sites?tab=costs&session=ended');
  });
});
