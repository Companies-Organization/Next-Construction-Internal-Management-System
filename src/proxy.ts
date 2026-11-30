import { NextResponse, type NextRequest } from 'next/server';
import { ACCESS_COOKIE, CSRF_COOKIE, verifyAccessToken } from '@/server/auth/jwt';
import { passwordPathFor } from '@/server/auth/redirect';
import { buildCsp, newNonce } from '@/server/http/security-headers';
import { expiredTokenAction } from '@/server/http/session-gate';

/**
 * Runs before every request:
 * - pages: Content-Security-Policy with a fresh nonce, the CSRF cookie, and a first
 *   sign-in gate (an expired access token is refreshed via /api/auth/session-refresh);
 * - /api and /.well-known: passed through (each route checks auth, CSRF and limits).
 * Real authorisation (active user, token version, role, session) happens again in every
 * page, server action and route handler via requireRole / requirePageRole.
 */
const PUBLIC_PAGES = ['/login', '/portal/login'];
const dev = process.env.NODE_ENV !== 'production';

/** The only pages a user who must change their password may open (staff and portal). */
const isPasswordPage = (pathname: string): boolean =>
  pathname.startsWith('/account/password') || pathname.startsWith('/portal/account/password');

function randomToken(): string {
  const b = new Uint8Array(24);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith('/api/') || pathname.startsWith('/.well-known/'))
    return NextResponse.next();

  if (!PUBLIC_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    const claims = await verifyAccessToken(
      request.cookies.get(ACCESS_COOKIE)?.value,
      process.env.JWT_PUBLIC_KEY ?? '',
    );
    if (!claims) {
      if (expiredTokenAction(request.method, request.nextUrl.searchParams) === 'refresh') {
        // Try the refresh token first; that route sends the user to sign-in if it can't.
        // The redirect is a 307, so a form submit arrives there as a POST with its data.
        const url = new URL('/api/auth/session-refresh', request.url);
        url.searchParams.set('next', `${pathname}${search}`);
        return NextResponse.redirect(url);
      }
    } else if (claims.mcp && !isPasswordPage(pathname))
      return NextResponse.redirect(new URL(passwordPathFor(claims.role), request.url));
  }

  const nonce = newNonce();
  const csp = buildCsp(nonce, dev);
  const requestHeaders = new Headers(request.headers);
  // Next.js reads the CSP from the request to put the nonce on its own scripts.
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  if (!request.cookies.has(CSRF_COOKIE)) {
    response.cookies.set(CSRF_COOKIE, randomToken(), {
      httpOnly: false,
      secure: !dev,
      sameSite: 'strict',
      path: '/',
    });
  }
  return response;
}

export const config = {
  matcher: [
    // Everything except Next internals and static files. Prefetches skip the CSP work.
    {
      source: '/((?!_next/static|_next/image|brand/|favicon.ico|icon.png|manifest.webmanifest).*)',
      // Link prefetches don't need a CSP nonce; the real navigation gets one (per the CSP guide).
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
