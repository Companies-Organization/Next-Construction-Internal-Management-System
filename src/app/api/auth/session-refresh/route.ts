import { NextResponse, type NextRequest } from 'next/server';
import type { Role } from '@/lib/auth/roles';
import { dbRateLimit, LIMITS } from '@/server/auth/db-rate-limit';
import { getClientInfo, refreshCookie, setAuthCookies, tokenSettings } from '@/server/auth/session';
import { getDataSource } from '@/server/db/data-source';
import { api, clientIp } from '@/server/http/api';
import { passwordPathFor, safeNext as safeNextFor, signInPathFor } from '@/server/auth/redirect';
import { markSessionEnded } from '@/server/http/session-gate';
import { refreshSession } from '@/server/services/token.service';

export const dynamic = 'force-dynamic';

/** Only same-site relative paths are allowed as a destination. */
function safeNext(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\'))
    return '/dashboard';
  if (next.startsWith('/api/')) return '/dashboard';
  return next;
}

/** Time for a request that won a parallel refresh to deliver its new cookies. */
const RACE_WAIT_MS = 300;

/** Rotates the refresh token and sets the new cookies, if the sign-in is still good. */
async function renewSession(
  req: NextRequest,
): Promise<'ended' | 'raced' | { mustChangePassword: boolean; role: Role }> {
  const raw = await refreshCookie();
  if (!raw) return 'ended';
  const ds = await getDataSource();
  const limit = await dbRateLimit(
    ds,
    `refresh:ip:${clientIp(req)}`,
    LIMITS.refreshPerIp.limit,
    LIMITS.refreshPerIp.windowMs,
  );
  if (!limit.allowed) return 'ended';
  const out = await refreshSession(ds, raw, await getClientInfo(), tokenSettings());
  if (!out.ok) return out.reason === 'raced' ? 'raced' : 'ended';
  await setAuthCookies(out.pair);
  return { mustChangePassword: out.user.mustChangePassword, role: out.user.role };
}

/**
 * GET /api/auth/session-refresh?next=/path — a page was opened after the access token
 * expired. Rotates the refresh token and goes back to the page, or to sign-in.
 * (The refresh cookie is SameSite=Strict, so other sites cannot trigger this.)
 */
export async function GET(req: NextRequest) {
  const next = safeNext(req.nextUrl.searchParams.get('next'));
  const result = await renewSession(req);
  if (result === 'ended') {
    const url = new URL(signInPathFor(next), req.url);
    if (next !== '/dashboard') url.searchParams.set('next', next);
    return NextResponse.redirect(url);
  }
  // 'raced': another tab refreshed a moment ago; its new cookies are already in the browser.
  if (result === 'raced') return NextResponse.redirect(new URL(next, req.url));
  const target = result.mustChangePassword
    ? passwordPathFor(result.role)
    : safeNextFor(result.role, next);
  return NextResponse.redirect(new URL(target, req.url));
}

/**
 * POST /api/auth/session-refresh?next=/path — a form was submitted (server action) after
 * the access token expired. The proxy sends it here with a 307, so after renewing the
 * session another 307 delivers the same submit, data included, to where it was going.
 */
export const POST = api(
  async (req: NextRequest) => {
    const next = safeNext(req.nextUrl.searchParams.get('next'));
    const result = await renewSession(req);
    if (result === 'raced') await new Promise((r) => setTimeout(r, RACE_WAIT_MS));
    const target = result === 'ended' ? markSessionEnded(next) : next;
    return NextResponse.redirect(new URL(target, req.url), 307);
  },
  // Same origin only; the renewal has its own database rate limit.
  { csrf: 'origin', noRateLimit: true },
);
