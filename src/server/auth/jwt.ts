// Deliberately free of `server-only` and DB imports: the proxy uses this too.
import { jwtVerify, SignJWT } from 'jose';
import { ROLES, type Role } from '@/lib/auth/roles';

export const SESSION_COOKIE = 'nc_session';
const ISSUER = 'nextcon-app';
const AUDIENCE = 'nextcon-app';

export interface SessionClaims {
  /** user id */
  sub: string;
  role: Role;
  /** token version; must match users.tokenVersion */
  tv: number;
  /** must change password before doing anything else */
  mcp: boolean;
}

function key(secret: string): Uint8Array {
  if (secret.length < 32) throw new Error('JWT secret too short');
  return new TextEncoder().encode(secret);
}

export async function signSession(
  claims: SessionClaims,
  secret: string,
  ttlHours: number,
): Promise<string> {
  return new SignJWT({ role: claims.role, tv: claims.tv, mcp: claims.mcp })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(claims.sub)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${ttlHours}h`)
    .sign(key(secret));
}

/** Returns the claims, or null if the token is missing, invalid, expired or malformed. */
export async function verifySession(
  token: string | undefined,
  secret: string,
): Promise<SessionClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(secret), {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ['HS256'],
    });
    const { sub, role, tv, mcp } = payload;
    if (typeof sub !== 'string' || typeof tv !== 'number' || typeof mcp !== 'boolean') return null;
    if (typeof role !== 'string' || !(ROLES as readonly string[]).includes(role)) return null;
    return { sub, role: role as Role, tv, mcp };
  } catch {
    return null;
  }
}
