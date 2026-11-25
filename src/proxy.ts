import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, verifySession } from '@/server/auth/jwt';

/**
 * First gate only: bounces requests without a valid token to /login.
 * Real authorisation (active user, token version, role) happens again in every
 * page, server action and route handler via requireRole / requirePageRole.
 */
const PUBLIC_PATHS = ['/login', '/api/health'];

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }

  const secret = process.env.JWT_SECRET ?? '';
  const claims =
    secret.length >= 32
      ? await verifySession(request.cookies.get(SESSION_COOKIE)?.value, secret)
      : null;

  if (!claims) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const url = new URL('/login', request.url);
    if (pathname !== '/') url.searchParams.set('next', `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  if (claims.mcp && !pathname.startsWith('/account/password') && !pathname.startsWith('/api/')) {
    return NextResponse.redirect(new URL('/account/password', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Everything except Next internals and static files.
    '/((?!_next/static|_next/image|brand/|favicon.ico|icon.png|manifest.webmanifest|robots.txt).*)',
  ],
};
