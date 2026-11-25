import 'server-only';
import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import type { Role } from '@/lib/auth/roles';
import { env, isProduction } from '@/server/config/env';
import { getDataSource } from '@/server/db/data-source';
import { User } from '@/server/entities';
import { SESSION_COOKIE, signSession, verifySession, type SessionClaims } from './jwt';

export interface SessionUser {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  role: Role;
  mustChangePassword: boolean;
}

export async function setSessionCookie(claims: SessionClaims): Promise<void> {
  const { JWT_SECRET, SESSION_HOURS } = env();
  const token = await signSession(claims, JWT_SECRET, SESSION_HOURS);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isProduction(),
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_HOURS * 60 * 60,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

/**
 * The signed-in user, re-checked against the database on every request
 * (active, token version, current role). Cached for the duration of one request.
 */
export const getSession = cache(async (): Promise<SessionUser | null> => {
  const jar = await cookies();
  const claims = await verifySession(jar.get(SESSION_COOKIE)?.value, env().JWT_SECRET);
  if (!claims) return null;

  const ds = await getDataSource();
  const user = await ds.getRepository(User).findOne({ where: { id: claims.sub } });
  if (!user || !user.isActive || user.tokenVersion !== claims.tv) return null;

  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    email: user.email,
    role: user.role, // always the DB role, never the token's
    mustChangePassword: user.mustChangePassword,
  };
});

/** Client IP as reported by the reverse proxy (Caddy/Nginx sets X-Forwarded-For). */
export async function getClientIp(): Promise<string> {
  const h = await headers();
  const fwd = h.get('x-forwarded-for');
  return fwd?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown';
}
