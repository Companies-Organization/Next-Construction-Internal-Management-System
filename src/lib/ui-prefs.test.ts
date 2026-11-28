import { describe, expect, it } from 'vitest';
import { parseThemeMode } from './ui-prefs';

describe('parseThemeMode', () => {
  it('reads dark', () => expect(parseThemeMode('dark')).toBe('dark'));
  it('reads light', () => expect(parseThemeMode('light')).toBe('light'));
  it('falls back to light for a missing or unknown value', () => {
    expect(parseThemeMode(undefined)).toBe('light');
    expect(parseThemeMode('')).toBe('light');
    expect(parseThemeMode('DARK; path=/')).toBe('light');
  });
});
