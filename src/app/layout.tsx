import { AppRouterCacheProvider } from '@mui/material-nextjs/v16-appRouter';
import type { Metadata, Viewport } from 'next';
import { cookies, headers } from 'next/headers';
import { Archivo } from 'next/font/google';
import type { ReactNode } from 'react';
import { AppProviders } from '@/components/AppProviders';
import { ThemeModeProvider } from '@/components/ThemeModeProvider';
import { WebVitals } from '@/components/WebVitals';
import { t } from '@/lib/strings/en';
import { parseThemeMode, THEME_COLOR, THEME_COOKIE } from '@/lib/ui-prefs';

const sans = Archivo({ subsets: ['latin'], variable: '--font-sans' });

export const metadata: Metadata = {
  title: { default: t.app.name, template: `%s · ${t.app.name}` },
};

async function themeMode() {
  return parseThemeMode((await cookies()).get(THEME_COOKIE)?.value);
}

export async function generateViewport(): Promise<Viewport> {
  return { themeColor: THEME_COLOR[await themeMode()], width: 'device-width', initialScale: 1 };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  // The proxy puts a per-request nonce here; MUI's <style> tags carry it (see the CSP).
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  const mode = await themeMode();
  return (
    <html lang="en" className={sans.variable} style={{ colorScheme: mode }}>
      <body>
        <AppRouterCacheProvider options={{ enableCssLayer: true, nonce }}>
          <ThemeModeProvider initialMode={mode}>
            <AppProviders>{children}</AppProviders>
            <WebVitals />
          </ThemeModeProvider>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
