'use client';
import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { THEME_COOKIE, type ThemeMode } from '@/lib/ui-prefs';
import { createAppTheme } from '@/theme/theme';

type ThemeModeContext = { mode: ThemeMode; setMode: (mode: ThemeMode) => void };

const Ctx = createContext<ThemeModeContext>({ mode: 'light', setMode: () => {} });

/** Light or dark theme for the whole app; the choice is kept in a cookie the server reads. */
export function ThemeModeProvider({
  initialMode,
  children,
}: {
  initialMode: ThemeMode;
  children: ReactNode;
}) {
  const router = useRouter();
  const [mode, setModeState] = useState<ThemeMode>(initialMode);
  const theme = useMemo(() => createAppTheme(mode), [mode]);

  const value = useMemo<ThemeModeContext>(
    () => ({
      mode,
      setMode: (next) => {
        setModeState(next);
        document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
        // Refresh server output (browser bar colour) without a full reload.
        router.refresh();
      },
    }),
    [mode, router],
  );

  return (
    <Ctx.Provider value={value}>
      <ThemeProvider theme={theme}>
        <CssBaseline enableColorScheme />
        {children}
      </ThemeProvider>
    </Ctx.Provider>
  );
}

export function useThemeMode(): ThemeModeContext {
  return useContext(Ctx);
}
