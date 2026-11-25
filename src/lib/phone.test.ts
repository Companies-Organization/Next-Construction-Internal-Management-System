import { describe, expect, it } from 'vitest';
import { formatPhone, normalizePhone } from './phone';

describe('normalizePhone', () => {
  it('accepts Sri Lankan numbers in common forms', () => {
    for (const v of [
      '0771234567',
      '077 123 4567',
      '771234567',
      '+94771234567',
      '+94 77 123 4567',
      '0094771234567',
    ]) {
      expect(normalizePhone(v)).toBe('+94771234567');
    }
  });
  it('accepts foreign numbers with a country code', () => {
    expect(normalizePhone('+44 20 7946 0958')).toBe('+442079460958');
  });
  it('rejects junk and wrong lengths', () => {
    for (const v of ['', 'abc', '07712345', '+94 77 123', '12345'])
      expect(normalizePhone(v)).toBeNull();
  });
  it('formats Sri Lankan numbers for display', () => {
    expect(formatPhone('+94771234567')).toBe('077 123 4567');
    expect(formatPhone('+442079460958')).toBe('+442079460958');
  });
});
