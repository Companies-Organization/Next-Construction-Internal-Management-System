import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { api } from '@/server/http/api';

export const dynamic = 'force-dynamic';

const metric = z.object({
  name: z.enum(['CLS', 'FCP', 'FID', 'INP', 'LCP', 'TTFB']),
  value: z.number().finite().min(0).max(600_000),
  rating: z.enum(['good', 'needs-improvement', 'poor']).optional(),
  id: z.string().max(80),
  navigationType: z.string().max(30).optional(),
  path: z.string().max(200),
});

/** Receives Web Vitals beacons (see WebVitals.tsx) and logs them as one JSON line each. */
export const POST = api(
  async (req: NextRequest) => {
    const parsed = metric.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return new Response(null, { status: 400 });
    // Paths only (no query strings), so no personal data lands in the log.
    const m = parsed.data;
    console.info(
      JSON.stringify({ level: 'info', msg: 'web-vital', ...m, path: m.path.split('?')[0] }),
    );
    return new Response(null, { status: 204 });
  },
  // A beacon can't add the CSRF header; the origin check still applies. It changes nothing.
  { csrf: 'origin' },
);
