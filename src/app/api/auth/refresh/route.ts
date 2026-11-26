import type { NextRequest } from 'next/server';
import { dbRateLimit, LIMITS } from '@/server/auth/db-rate-limit';
import {
  clearAuthCookies,
  getClientInfo,
  refreshCookie,
  setAuthCookies,
  tokenSettings,
} from '@/server/auth/session';
import { getDataSource } from '@/server/db/data-source';
import { api, clientIp, json, preflight } from '@/server/http/api';
import { refreshSession } from '@/server/services/token.service';

export const dynamic = 'force-dynamic';
export const OPTIONS = preflight;

/**
 * POST /api/auth/refresh — swaps the refresh cookie for a new access + refresh pair.
 * 200 { accessToken, expiresIn } · 409 another tab just refreshed (retry) · 401 sign in again.
 */
export const POST = api(
  async (req: NextRequest) => {
    const ds = await getDataSource();
    const limit = await dbRateLimit(
      ds,
      `refresh:ip:${clientIp(req)}`,
      LIMITS.refreshPerIp.limit,
      LIMITS.refreshPerIp.windowMs,
    );
    if (!limit.allowed)
      return json(
        { error: 'Too many requests.' },
        { status: 429, headers: { 'Retry-After': String(Math.ceil(limit.retryAfterMs / 1000)) } },
      );
    const s = tokenSettings();
    const out = await refreshSession(ds, await refreshCookie(), await getClientInfo(), s);
    if (!out.ok) {
      if (out.reason === 'raced') return json({ error: 'Already refreshed.' }, { status: 409 });
      await clearAuthCookies();
      return json({ error: 'Please sign in again.' }, { status: 401 });
    }
    await setAuthCookies(out.pair);
    return json({
      accessToken: out.pair.accessToken,
      tokenType: 'Bearer',
      expiresIn: s.accessMinutes * 60,
    });
  },
  { noRateLimit: true },
);
