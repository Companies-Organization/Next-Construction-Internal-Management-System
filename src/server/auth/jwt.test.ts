import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { signSession, verifySession } from './jwt';

const SECRET = 'a'.repeat(40);
const claims = {
  sub: '11111111-1111-4111-8111-111111111111',
  role: 'MANAGER' as const,
  tv: 3,
  mcp: false,
};

describe('session JWT', () => {
  it('round-trips claims', async () => {
    const token = await signSession(claims, SECRET, 12);
    await expect(verifySession(token, SECRET)).resolves.toEqual(claims);
  });

  it('rejects a token signed with another secret', async () => {
    const token = await signSession(claims, 'b'.repeat(40), 12);
    await expect(verifySession(token, SECRET)).resolves.toBeNull();
  });

  it('rejects a tampered token', async () => {
    const token = await signSession(claims, SECRET, 12);
    const [h, p, s] = token.split('.');
    const payload = JSON.parse(Buffer.from(p!, 'base64url').toString());
    payload.role = 'ADMIN';
    const forged = `${h}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.${s}`;
    await expect(verifySession(forged, SECRET)).resolves.toBeNull();
  });

  it('rejects an expired token', async () => {
    const token = await new SignJWT({ role: 'MANAGER', tv: 0, mcp: false })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(claims.sub)
      .setIssuer('nextcon-app')
      .setAudience('nextcon-app')
      .setIssuedAt(Math.floor(Date.now() / 1000) - 13 * 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 3600)
      .sign(new TextEncoder().encode(SECRET));
    await expect(verifySession(token, SECRET)).resolves.toBeNull();
  });

  it('rejects an unknown role', async () => {
    const token = await new SignJWT({ role: 'SUPERUSER', tv: 0, mcp: false })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(claims.sub)
      .setIssuer('nextcon-app')
      .setAudience('nextcon-app')
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(SECRET));
    await expect(verifySession(token, SECRET)).resolves.toBeNull();
  });

  it('rejects "none" algorithm tokens and garbage', async () => {
    const unsigned = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from(JSON.stringify({ sub: claims.sub, role: 'ADMIN', tv: 0, mcp: false })).toString('base64url')}.`;
    await expect(verifySession(unsigned, SECRET)).resolves.toBeNull();
    await expect(verifySession('not-a-jwt', SECRET)).resolves.toBeNull();
    await expect(verifySession(undefined, SECRET)).resolves.toBeNull();
  });
});
