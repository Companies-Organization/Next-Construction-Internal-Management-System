import { describe, expect, it } from 'vitest';
import { COUNTRIES, countryName } from './countries';

describe('COUNTRIES', () => {
  it('has unique codes and unique names (no retired duplicates like UK)', () => {
    expect(new Set(COUNTRIES.map(([c]) => c)).size).toBe(COUNTRIES.length);
    expect(new Set(COUNTRIES.map(([, n]) => n)).size).toBe(COUNTRIES.length);
  });
  it('names common codes', () => {
    expect(countryName('LK')).toBe('Sri Lanka');
    expect(countryName('GB')).toBe('United Kingdom');
    expect(countryName('UK')).toBe('UK');
  });
});
