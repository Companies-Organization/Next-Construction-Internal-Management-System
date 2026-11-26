import { generateKeyPairSync } from 'node:crypto';
import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { bearerToken, decodePem, publicJwk, signAccessToken, verifyAccessToken } from './jwt';

function pair() {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return {
    priv: Buffer.from(privateKey).toString('base64'),
    pub: Buffer.from(publicKey).toString('base64'),
  };
}
const A = pair();
const B = pair();
const claims = {
  sub: '11111111-1111-4111-8111-111111111111',
  role: 'MANAGER' as const,
  tv: 3,
  mcp: false,
  sid: '22222222-2222-4222-8222-222222222222',
};
const sign = (keys = A, ttlMinutes = 15) =>
  signAccessToken(claims, { privateKeyPem: keys.priv, keyId: 'k1', ttlMinutes });

describe('RS256 access token', () => {
  it('round-trips claims and names its key', async () => {
    const token = await sign();
    const header = JSON.parse(Buffer.from(token.split('.')[0]!, 'base64url').toString());
    expect(header).toMatchObject({ alg: 'RS256', kid: 'k1', typ: 'JWT' });
    await expect(verifyAccessToken(token, A.pub)).resolves.toEqual(claims);
  });

  it('rejects a token signed with another key', async () => {
    await expect(verifyAccessToken(await sign(B), A.pub)).resolves.toBeNull();
  });

  it('rejects a tampered token', async () => {
    const [h, p, s] = (await sign()).split('.');
    const payload = JSON.parse(Buffer.from(p!, 'base64url').toString());
    payload.role = 'ADMIN';
    const forged = `${h}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.${s}`;
    await expect(verifyAccessToken(forged, A.pub)).resolves.toBeNull();
  });

  it('rejects an expired token', async () => {
    const now = Math.floor(Date.now() / 1000);
    const { createPrivateKey } = await import('node:crypto');
    const token = await new SignJWT({ role: 'MANAGER', tv: 0, mcp: false, sid: claims.sid })
      .setProtectedHeader({ alg: 'RS256' })
      .setSubject(claims.sub)
      .setIssuer('nextcon-app')
      .setAudience('nextcon-app')
      .setIssuedAt(now - 3600)
      .setExpirationTime(now - 60)
      .sign(createPrivateKey(decodePem(A.priv)));
    await expect(verifyAccessToken(token, A.pub)).resolves.toBeNull();
  });

  it('rejects HS256 tokens, even when "signed" with the public key text', async () => {
    const token = await new SignJWT({ ...claims })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(claims.sub)
      .setIssuer('nextcon-app')
      .setAudience('nextcon-app')
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(decodePem(A.pub)));
    await expect(verifyAccessToken(token, A.pub)).resolves.toBeNull();
  });

  it('rejects "none" tokens, garbage and missing values', async () => {
    const unsigned = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from(JSON.stringify({ ...claims, role: 'ADMIN' })).toString('base64url')}.`;
    await expect(verifyAccessToken(unsigned, A.pub)).resolves.toBeNull();
    await expect(verifyAccessToken('not-a-jwt', A.pub)).resolves.toBeNull();
    await expect(verifyAccessToken(undefined, A.pub)).resolves.toBeNull();
    await expect(verifyAccessToken(await sign(), '')).resolves.toBeNull();
  });

  it('publishes the public key as a JWK without private parts', async () => {
    const jwk = await publicJwk(A.pub, 'k1');
    expect(jwk).toMatchObject({ kty: 'RSA', kid: 'k1', alg: 'RS256', use: 'sig' });
    expect(jwk).not.toHaveProperty('d');
  });

  it('accepts PEM with escaped newlines as well as base64', async () => {
    const escaped = decodePem(A.pub).replace(/\n/g, '\\n');
    await expect(verifyAccessToken(await sign(), escaped)).resolves.toEqual(claims);
  });

  it('reads Bearer tokens', () => {
    expect(bearerToken('Bearer abc.def.ghi')).toBe('abc.def.ghi');
    expect(bearerToken('bearer x')).toBe('x');
    expect(bearerToken('Basic abc')).toBeNull();
    expect(bearerToken(null)).toBeNull();
  });
});
