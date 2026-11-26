import 'server-only';
import { clientIpFrom } from './client-ip';
import { timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { AppError, ForbiddenError, UnauthorizedError } from '@/server/auth/errors';
import {
  ACCESS_COOKIE,
  bearerToken,
  CSRF_COOKIE,
  CSRF_HEADER,
  REFRESH_COOKIE,
} from '@/server/auth/jwt';
import { limiters } from '@/server/auth/rate-limit';
import { env } from '@/server/config/env';
import { getDataSource } from '@/server/db/data-source';
import { recordAudit } from '@/server/services/audit.service';

const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export const clientIp = (req: Request): string => clientIpFrom(req.headers);

/** Origins allowed to call /api from a browser: this app plus CORS_ORIGINS. */
function allowedOrigins(req: NextRequest): Set<string> {
  const e = env();
  return new Set([new URL(e.APP_URL).origin, req.nextUrl.origin, ...e.CORS_ORIGINS]);
}

/** CORS headers for a listed cross-site origin (never a wildcard; credentials allowed). */
function corsHeaders(req: NextRequest): Record<string, string> {
  const origin = req.headers.get('origin');
  if (!origin || !env().CORS_ORIGINS.includes(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    Vary: 'Origin',
  };
}

/** Answers browser pre-flight requests. Unlisted origins get no CORS headers (browser blocks). */
export function preflight(req: NextRequest): Response {
  const headers = corsHeaders(req);
  if (headers['Access-Control-Allow-Origin']) {
    Object.assign(headers, {
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-CSRF-Token',
      'Access-Control-Max-Age': '600',
    });
  }
  return new Response(null, { status: 204, headers });
}

const sameToken = (a: string, b: string): boolean => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * CSRF check for a state-changing request. Returns the reason it fails, or null.
 * - Bearer-token requests are exempt: a browser never adds that header by itself.
 * - The Origin (or Sec-Fetch-Site) must be this app or a listed CORS origin.
 * - Cookie-authenticated requests must echo the CSRF cookie in X-CSRF-Token.
 */
export function csrfProblem(req: NextRequest, mode: 'full' | 'origin'): string | null {
  if (!UNSAFE.has(req.method)) return null;
  if (bearerToken(req.headers.get('authorization'))) return null;
  const origin = req.headers.get('origin');
  if (origin) {
    if (!allowedOrigins(req).has(origin)) return 'origin_not_allowed';
  } else {
    const site = req.headers.get('sec-fetch-site');
    if (site && site !== 'same-origin' && site !== 'none') return 'cross_site';
  }
  if (mode === 'origin') return null;
  const usesCookies = req.cookies.has(ACCESS_COOKIE) || req.cookies.has(REFRESH_COOKIE);
  if (!usesCookies) return null;
  const cookie = req.cookies.get(CSRF_COOKIE)?.value;
  const header = req.headers.get(CSRF_HEADER);
  if (!cookie || !header || !sameToken(cookie, header)) return 'csrf_token_mismatch';
  return null;
}

/** Security events are audited at most once per IP and kind every few minutes. */
const lastLogged = new Map<string, number>();
async function auditSecurity(action: string, req: NextRequest, detail: Record<string, unknown>) {
  await auditSecurityEvent(action, clientIp(req), {
    ...detail,
    path: req.nextUrl.pathname,
    method: req.method,
  });
}

/** Records a security event (rate limited, CSRF rejected, access denied), throttled per IP. */
export async function auditSecurityEvent(
  action: string,
  ip: string,
  detail: Record<string, unknown>,
): Promise<void> {
  const key = `${action}:${ip}`;
  const now = Date.now();
  if ((lastLogged.get(key) ?? 0) > now - 5 * 60_000) return;
  lastLogged.set(key, now);
  if (lastLogged.size > 5000) lastLogged.clear();
  try {
    const ds = await getDataSource();
    await recordAudit(ds.manager, null, {
      entityType: 'Auth',
      action,
      newValue: { ...detail, ip },
    });
  } catch (err) {
    console.error('[audit] could not record security event', err);
  }
}

export interface ApiOptions {
  /** 'full' (default): origin + double-submit token; 'origin': origin only (sign-in). */
  csrf?: 'full' | 'origin';
  /** Skip the general per-IP limit (the route applies its own). */
  noRateLimit?: boolean;
}

export const json = (body: unknown, init?: ResponseInit) => NextResponse.json(body, init);

/**
 * Wraps an /api route handler: CORS headers, per-IP rate limit, CSRF checks,
 * and one JSON error format. Authentication stays inside each handler (requireRole).
 */
export function api<C>(
  handler: (req: NextRequest, ctx: C) => Promise<Response>,
  opts: ApiOptions = {},
) {
  return async (req: NextRequest, ctx: C): Promise<Response> => {
    const cors = corsHeaders(req);
    const done = (res: Response) => {
      for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
      res.headers.set('Cache-Control', 'no-store');
      return res;
    };

    if (!opts.noRateLimit) {
      const hit = limiters.api.hit(clientIp(req));
      if (!hit.allowed) {
        await auditSecurity('RATE_LIMITED', req, { scope: 'api' });
        return done(
          json(
            { error: 'Too many requests. Please wait a moment.' },
            { status: 429, headers: { 'Retry-After': String(Math.ceil(hit.retryAfterMs / 1000)) } },
          ),
        );
      }
    }

    const problem = csrfProblem(req, opts.csrf ?? 'full');
    if (problem) {
      await auditSecurity('CSRF_REJECTED', req, {
        reason: problem,
        origin: req.headers.get('origin'),
      });
      return done(
        json(
          { error: 'Request blocked for your security. Reload the page and try again.' },
          { status: 403 },
        ),
      );
    }

    try {
      return done(await handler(req, ctx));
    } catch (err) {
      if (err instanceof UnauthorizedError)
        return done(json({ error: err.message }, { status: 401 }));
      if (err instanceof ForbiddenError) {
        await auditSecurity('ACCESS_DENIED', req, {});
        return done(json({ error: err.message }, { status: 403 }));
      }
      if (err instanceof AppError)
        return done(json({ error: err.message, fieldErrors: err.fieldErrors }, { status: 400 }));
      console.error('[api] unexpected error', req.nextUrl.pathname, err);
      return done(json({ error: 'Something went wrong. Please try again.' }, { status: 500 }));
    }
  };
}
