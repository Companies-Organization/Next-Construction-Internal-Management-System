import type { NextConfig } from 'next';

const production = process.env.NODE_ENV === 'production';

/** Sent with every response. The Content-Security-Policy (per-request nonce) is set in src/proxy.ts. */
const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(self), geolocation=(), microphone=(), payment=(), usb=()',
  },
  { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
  { key: 'X-DNS-Prefetch-Control', value: 'off' },
  { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
  // Production only: HTTPS for a year, and a separate browsing context group.
  // (COOP makes the dev server's live reload loop in some embedded browsers.)
  ...(production
    ? [
        { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
        { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
      ]
    : []),
];

/** Extra hosts allowed to post Server Actions (only when a proxy changes the Host header). */
const serverActionOrigins = (process.env.SERVER_ACTIONS_ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  // Small self-contained server for Docker (`node server.js`).
  output: 'standalone',
  poweredByHeader: false,
  compress: true,
  // TypeORM, pg and the PDF library must run as plain Node modules, not be bundled.
  serverExternalPackages: ['typeorm', 'pg', '@node-rs/argon2', '@react-pdf/renderer'],
  // Version-skew protection across deploys (set DEPLOYMENT_ID, e.g. the git commit, at build time).
  deploymentId: process.env.DEPLOYMENT_ID || undefined,
  // Never ship browser source maps to production.
  productionBrowserSourceMaps: false,
  experimental: {
    // React taint APIs: secrets and DB rows marked server-only can't reach the browser.
    taint: true,
    // `forbidden()` / `unauthorized()` answer 403 / 401 and render forbidden.tsx / unauthorized.tsx.
    authInterrupts: true,
    serverActions: {
      // Forms carry no files (uploads go to /api/files), so keep the default small.
      bodySizeLimit: '1mb',
      allowedOrigins: serverActionOrigins,
    },
    // Import only the components used from these big packages (MUI core/icons are on by default).
    optimizePackageImports: ['@mui/x-date-pickers', 'material-react-table', 'dayjs'],
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // Let a reverse proxy (nginx) stream pages instead of buffering them.
      { source: '/:path*', headers: [{ key: 'X-Accel-Buffering', value: 'no' }] },
    ];
  },
};

export default nextConfig;
