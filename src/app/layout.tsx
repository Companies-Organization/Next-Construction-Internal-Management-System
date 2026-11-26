import { AppRouterCacheProvider } from '@mui/material-nextjs/v16-appRouter';
import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { Archivo } from 'next/font/google';
import type { ReactNode } from 'react';
import { AppProviders } from '@/components/AppProviders';
import { WebVitals } from '@/components/WebVitals';
import { t } from '@/lib/strings/en';
import { theme } from '@/theme/theme';

const sans = Archivo({ subsets: ['latin'], variable: '--font-sans' });

export const metadata: Metadata = {
  title: { default: t.app.name, template: `%s · ${t.app.name}` },
};

export const viewport: Viewport = {
  themeColor: '#FFFFFF',
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // The proxy puts a per-request nonce here; MUI's <style> tags carry it (see the CSP).
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <html lang="en" className={sans.variable}>
      <body>
        <AppRouterCacheProvider options={{ enableCssLayer: true, nonce }}>
          <ThemeProvider theme={theme}>
            <CssBaseline />
            <AppProviders>{children}</AppProviders>
            <WebVitals />
          </ThemeProvider>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
