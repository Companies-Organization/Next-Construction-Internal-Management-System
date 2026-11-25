import { describe, expect, it } from 'vitest';
import { ageOn, parseNic } from './nic';

const today = new Date('2026-11-25T00:00:00Z');

describe('parseNic', () => {
  it('reads an old-format male NIC', () => {
    // day 340 in 1985 (non-leap; NIC counts Feb 29) → Dec 5
    expect(parseNic('853400937v', today)).toEqual({
      nic: '853400937V',
      format: 'OLD',
      dateOfBirth: '1985-12-05',
      gender: 'MALE',
    });
  });
  it('reads an old-format female NIC (+500)', () => {
    expect(parseNic('908401234V', today)).toMatchObject({
      gender: 'FEMALE',
      dateOfBirth: '1990-12-05',
    });
  });
  it('reads a new-format NIC', () => {
    expect(parseNic('199803101234', today)).toMatchObject({
      format: 'NEW',
      gender: 'MALE',
      dateOfBirth: '1998-01-31',
    });
    expect(parseNic('199803201234', today)).toMatchObject({ dateOfBirth: '1998-02-01' });
    expect(parseNic('200006001234', today)).toMatchObject({ dateOfBirth: '2000-02-29' });
    expect(parseNic('200006101234', today)).toMatchObject({ dateOfBirth: '2000-03-01' });
  });
  it('handles early-year days and March in non-leap years', () => {
    expect(parseNic('199500101234', today)).toMatchObject({ dateOfBirth: '1995-01-01' });
    expect(parseNic('199506101234', today)).toMatchObject({ dateOfBirth: '1995-03-01' });
    expect(parseNic('199536601234', today)).toMatchObject({ dateOfBirth: '1995-12-31' });
  });
  it('rejects bad formats and impossible days', () => {
    expect(parseNic('12345', today)).toBeNull();
    expect(parseNic('850000937V', today)).toBeNull(); // day 0
    expect(parseNic('853670937V', today)).toBeNull(); // day 367
    expect(parseNic('199506001234', today)).toBeNull(); // Feb 29 in a non-leap year
    expect(parseNic('203001001234', today)).toBeNull(); // future
  });
});

describe('ageOn', () => {
  it('counts whole years', () => {
    expect(ageOn('2008-11-25', today)).toBe(18);
    expect(ageOn('2008-11-26', today)).toBe(17);
  });
});
