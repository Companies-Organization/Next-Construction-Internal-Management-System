import 'server-only';
import { randomBytes } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import type { Role } from '@/lib/auth/roles';
import { env, isProduction } from '@/server/config/env';
import { clientIpFrom } from '@/server/http/client-ip';
import { taintObject } from '@/server/security/taint';
import { getDataSource } from '@/server/db/data-source';
import { User } from '@/server/entities';
import {
  isSessionActive,
  type ClientInfo,
  type TokenPair,
  type TokenSettings,
} from '@/server/services/token.service';
import { ACCESS_COOKIE, bearerToken, CSRF_COOKIE, REFRESH_COOKIE, verifyAccessToken } from './jwt';

export interface SessionUser {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  role: Role;
  mustChangePassword: boolean;
  /** The client a CLIENT user belongs to; null for staff. */
  clientId: string | null;
  /** The sign-in this request belongs to. */
  sessionId: string;
}

export function tokenSettings(): TokenSettings {
  const e = env();
  return {
    privateKeyPem: e.JWT_PRIVATE_KEY,
    keyId: e.JWT_KEY_ID,
    accessMinutes: e.ACCESS_TOKEN_MINUTES,
    refreshDays: e.REFRESH_TOKEN_DAYS,
    sessionMaxDays: e.SESSION_MAX_DAYS,
  };
}

/** Where the refresh cookie is sent: only the token endpoints ever see it. */
export const REFRESH_COOKIE_PATH = '/api/auth';

/** Sets the access, refresh and CSRF cookies for a new or rotated token pair. */
export async function setAuthCookies(pair: TokenPair): Promise<void> {
  const jar = await cookies();
  const secure = isProduction();
  jar.set(ACCESS_COOKIE, pair.accessToken, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    expires: pair.accessExpiresAt,
  });
  jar.set(REFRESH_COOKIE, pair.refreshToken, {
    httpOnly: true,
    secure,
    sameSite: 'strict',
    path: REFRESH_COOKIE_PATH,
    expires: pair.refreshExpiresAt,
  });
  if (!jar.get(CSRF_COOKIE)) setCsrfCookie(jar, newCsrfToken());
}

export const newCsrfToken = (): string => randomBytes(24).toString('base64url');

function setCsrfCookie(jar: Awaited<ReturnType<typeof cookies>>, value: string) {
  // Readable by the page on purpose (double-submit); useless to other sites.
  jar.set(CSRF_COOKIE, value, {
    httpOnly: false,
    secure: isProduction(),
    sameSite: 'strict',
    path: '/',
  });
}

/** Replaces only the access-token cookie (same session, e.g. after a password change). */
export async function setAccessCookie(token: string, expiresAt: Date): Promise<void> {
  (await cookies()).set(ACCESS_COOKIE, token, {
    httpOnly: true,
    secure: isProduction(),
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  });
}

export async function clearAuthCookies(): Promise<void> {
  const jar = await cookies();
  jar.delete(ACCESS_COOKIE);
  jar.delete({ name: REFRESH_COOKIE, path: REFRESH_COOKIE_PATH });
}

/** The refresh token sent with this request (only /api/auth/* receives it). */
export async function refreshCookie(): Promise<string | null> {
  return (await cookies()).get(REFRESH_COOKIE)?.value ?? null;
}

/**
 * The signed-in user: from the access-token cookie (browser) or an
 * `Authorization: Bearer` header (API clients). Re-checked against the database on every
 * request — active, token version, current role, and the sign-in not revoked.
 * Cached for the duration of one request.
 */
export const getSession = cache(async (): Promise<SessionUser | null> => {
  const [jar, h] = await Promise.all([cookies(), headers()]);
  const token = bearerToken(h.get('authorization')) ?? jar.get(ACCESS_COOKIE)?.value;
  const claims = await verifyAccessToken(token, env().JWT_PUBLIC_KEY);
  if (!claims) return null;

  const ds = await getDataSource();
  const user = await ds.getRepository(User).findOne({ where: { id: claims.sub } });
  taintObject('Pass the SessionUser DTO to the client, never the user row.', user);
  if (!user || !user.isActive || user.tokenVersion !== claims.tv) return null;
  if (!(await isSessionActive(ds, claims.sid))) return null;

  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    email: user.email,
    role: user.role, // always the DB role, never the token's
    mustChangePassword: user.mustChangePassword,
    clientId: user.clientId,
    sessionId: claims.sid,
  };
});

/** Client IP as reported by the reverse proxy (Caddy/Nginx sets X-Forwarded-For). */
export async function getClientIp(): Promise<string> {
  return clientIpFrom(await headers());
}

export async function getClientInfo(): Promise<ClientInfo> {
  const h = await headers();
  return { ip: await getClientIp(), userAgent: h.get('user-agent') };
}
