import { getContrastRatio } from '@mui/material/styles';
import { describe, expect, it } from 'vitest';
import { THEME_COLOR } from '@/lib/ui-prefs';
import { createAppTheme } from './theme';

describe('createAppTheme', () => {
  it('keeps the light theme as it was', () => {
    const p = createAppTheme('light').palette;
    expect(p.mode).toBe('light');
    expect(p.primary.main).toBe('#427A9B');
    expect(p.background.default).toBe('#FFFFFF');
    expect(p.text.primary).toBe('#1A1D21');
    expect(p.tableHead).toBe('#EDF3F7');
  });

  it('builds a dark theme', () => {
    const p = createAppTheme('dark').palette;
    expect(p.mode).toBe('dark');
    expect(getContrastRatio(p.background.default, '#FFFFFF')).toBeGreaterThan(12);
  });

  for (const mode of ['light', 'dark'] as const) {
    describe(mode, () => {
      const p = createAppTheme(mode).palette;
      const surfaces = [p.background.default, p.background.paper, p.grey50, p.tableHead];

      it('primary text is easy to read on every surface (≥ 7:1)', () => {
        for (const bg of surfaces)
          expect(getContrastRatio(p.text.primary, bg)).toBeGreaterThanOrEqual(7);
      });

      it('secondary text passes AA on every surface (≥ 4.5:1)', () => {
        for (const bg of surfaces)
          expect(getContrastRatio(p.text.secondary, bg)).toBeGreaterThanOrEqual(4.5);
      });

      it('status chip text passes AA on its tint (≥ 4.5:1)', () => {
        for (const c of [p.primary, p.success, p.warning, p.error]) {
          expect(getContrastRatio(c.dark, c.lighter!)).toBeGreaterThanOrEqual(4.5);
        }
      });

      it('button text passes on filled buttons (≥ 3:1)', () => {
        for (const c of [p.primary, p.error]) {
          expect(getContrastRatio(c.contrastText, c.main)).toBeGreaterThanOrEqual(3);
        }
      });

      it('word mark ink is readable on the sidebar', () => {
        expect(getContrastRatio(p.brandInk, p.background.paper)).toBeGreaterThanOrEqual(4.5);
      });
    });
  }
});

describe('THEME_COLOR', () => {
  it('matches the page background of each theme', () => {
    for (const mode of ['light', 'dark'] as const) {
      expect(THEME_COLOR[mode]).toBe(createAppTheme(mode).palette.background.default);
    }
  });
});
