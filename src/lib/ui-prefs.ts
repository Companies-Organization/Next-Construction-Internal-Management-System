/** Cookie holding the per-browser sidebar preference ('1' = collapsed). Read on the server, written by the shell. */
export const SIDEBAR_COOKIE = 'nc_sidebar';

/** Cookie holding the per-browser theme ('light' or 'dark'). Read on the server so pages open in it. */
export const THEME_COOKIE = 'nc_theme';

export type ThemeMode = 'light' | 'dark';

export function parseThemeMode(value: string | undefined): ThemeMode {
  return value === 'dark' ? 'dark' : 'light';
}

/** Browser bar colour for each theme (the page background). */
export const THEME_COLOR: Record<ThemeMode, string> = { light: '#FFFFFF', dark: '#111518' };
