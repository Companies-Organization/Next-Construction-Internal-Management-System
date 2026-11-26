import { NextResponse, type NextRequest } from 'next/server';
import { dbRateLimit, LIMITS } from '@/server/auth/db-rate-limit';
import { getClientInfo, refreshCookie, setAuthCookies, tokenSettings } from '@/server/auth/session';
import { getDataSource } from '@/server/db/data-source';
import { clientIp } from '@/server/http/api';
import { refreshSession } from '@/server/services/token.service';

export const dynamic = 'force-dynamic';

/** Only same-site relative paths are allowed as a destination. */
function safeNext(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\'))
    return '/dashboard';
  if (next.startsWith('/api/')) return '/dashboard';
  return next;
}

/**
 * GET /api/auth/session-refresh?next=/path — a page was opened after the access token
 * expired. Rotates the refresh token and goes back to the page, or to sign-in.
 * (The refresh cookie is SameSite=Strict, so other sites cannot trigger this.)
 */
export async function GET(req: NextRequest) {
  const next = safeNext(req.nextUrl.searchParams.get('next'));
  const toLogin = () => {
    const url = new URL('/login', req.url);
    if (next !== '/dashboard') url.searchParams.set('next', next);
    return NextResponse.redirect(url);
  };
  const raw = await refreshCookie();
  if (!raw) return toLogin();
  const ds = await getDataSource();
  const limit = await dbRateLimit(
    ds,
    `refresh:ip:${clientIp(req)}`,
    LIMITS.refreshPerIp.limit,
    LIMITS.refreshPerIp.windowMs,
  );
  if (!limit.allowed) return toLogin();
  const out = await refreshSession(ds, raw, await getClientInfo(), tokenSettings());
  // Another tab refreshed a moment ago: its new cookies are already in the browser.
  if (!out.ok && out.reason === 'raced') return NextResponse.redirect(new URL(next, req.url));
  if (!out.ok) return toLogin();
  await setAuthCookies(out.pair);
  return NextResponse.redirect(
    new URL(out.user.mustChangePassword ? '/account/password' : next, req.url),
  );
}
