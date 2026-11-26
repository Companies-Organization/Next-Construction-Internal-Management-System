import { publicJwk } from '@/server/auth/jwt';
import { env } from '@/server/config/env';

export const dynamic = 'force-dynamic';

/** The public key that verifies access tokens (JWKS), for other services and apps. */
export async function GET() {
  const e = env();
  const key = await publicJwk(e.JWT_PUBLIC_KEY, e.JWT_KEY_ID);
  return Response.json(
    { keys: [key] },
    { headers: { 'Cache-Control': 'public, max-age=3600', 'Access-Control-Allow-Origin': '*' } },
  );
}
