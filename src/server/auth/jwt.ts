// Deliberately free of `server-only` and DB imports: the proxy uses this too.
import {
  exportJWK,
  importPKCS8,
  importSPKI,
  jwtVerify,
  SignJWT,
  type CryptoKey,
  type JWK,
} from 'jose';
import { ROLES, type Role } from '@/lib/auth/roles';

/** Short-lived RS256 access token (HttpOnly cookie for the browser, Bearer for API clients). */
export const ACCESS_COOKIE = 'nc_at';
/** Opaque refresh token, only ever sent to /api/auth. */
export const REFRESH_COOKIE = 'nc_rt';
/** Double-submit CSRF token: readable by the page, echoed in the X-CSRF-Token header. */
export const CSRF_COOKIE = 'nc_csrf';
export const CSRF_HEADER = 'x-csrf-token';

const ISSUER = 'nextcon-app';
const AUDIENCE = 'nextcon-app';
const ALG = 'RS256';

export interface AccessClaims {
  /** user id */
  sub: string;
  role: Role;
  /** token version; must match users.tokenVersion */
  tv: number;
  /** must change password before doing anything else */
  mcp: boolean;
  /** sign-in session (refresh-token family) the token belongs to */
  sid: string;
}

/**
 * Keys come from the environment as PEM text, either base64-encoded on one line
 * (what `npm run keys:generate` writes) or as PEM with literal "\n" escapes.
 */
export function decodePem(value: string): string {
  const v = value.trim();
  if (v.startsWith('-----BEGIN')) return v.replace(/\\n/g, '\n');
  return Buffer.from(v, 'base64').toString('utf8');
}

const privateKeys = new Map<string, Promise<CryptoKey>>();
const publicKeys = new Map<string, Promise<CryptoKey>>();
const privateKey = (pem: string) => {
  let k = privateKeys.get(pem);
  if (!k) privateKeys.set(pem, (k = importPKCS8(decodePem(pem), ALG)));
  return k;
};
const publicKey = (pem: string) => {
  let k = publicKeys.get(pem);
  if (!k) publicKeys.set(pem, (k = importSPKI(decodePem(pem), ALG, { extractable: true })));
  return k;
};

export async function signAccessToken(
  claims: AccessClaims,
  opts: { privateKeyPem: string; keyId: string; ttlMinutes: number },
): Promise<string> {
  return new SignJWT({ role: claims.role, tv: claims.tv, mcp: claims.mcp, sid: claims.sid })
    .setProtectedHeader({ alg: ALG, kid: opts.keyId, typ: 'JWT' })
    .setSubject(claims.sub)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setJti(crypto.randomUUID())
    .setIssuedAt()
    .setExpirationTime(`${opts.ttlMinutes}m`)
    .sign(await privateKey(opts.privateKeyPem));
}

/** Returns the claims, or null if the token is missing, invalid, expired or malformed. */
export async function verifyAccessToken(
  token: string | undefined | null,
  publicKeyPem: string,
): Promise<AccessClaims | null> {
  if (!token || !publicKeyPem) return null;
  try {
    const { payload } = await jwtVerify(token, await publicKey(publicKeyPem), {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: [ALG],
    });
    const { sub, role, tv, mcp, sid } = payload;
    if (typeof sub !== 'string' || typeof tv !== 'number' || typeof mcp !== 'boolean') return null;
    if (typeof sid !== 'string') return null;
    if (typeof role !== 'string' || !(ROLES as readonly string[]).includes(role)) return null;
    return { sub, role: role as Role, tv, mcp, sid };
  } catch {
    return null;
  }
}

/** The public key as a JWK, for /.well-known/jwks.json. */
export async function publicJwk(publicKeyPem: string, keyId: string): Promise<JWK> {
  const jwk = await exportJWK(await publicKey(publicKeyPem));
  return { ...jwk, kid: keyId, alg: ALG, use: 'sig' };
}

/** "Bearer <token>" → token. */
export function bearerToken(authorization: string | null | undefined): string | null {
  const m = /^Bearer\s+(\S+)$/i.exec(authorization ?? '');
  return m ? m[1]! : null;
}
