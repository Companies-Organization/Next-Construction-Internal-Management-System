import type { NextRequest } from 'next/server';
import { clearAuthCookies, getSession, refreshCookie } from '@/server/auth/session';
import { getDataSource } from '@/server/db/data-source';
import { api, clientIp, json, preflight } from '@/server/http/api';
import { signOutSession } from '@/server/services/auth.service';

export const dynamic = 'force-dynamic';
export const OPTIONS = preflight;

/** POST /api/auth/logout — ends this sign-in (refresh token revoked) and clears the cookies. */
export const POST = api(async (req: NextRequest) => {
  await signOutSession(await getDataSource(), {
    user: await getSession(),
    refreshToken: await refreshCookie(),
    ip: clientIp(req),
  });
  await clearAuthCookies();
  return json({ ok: true });
});
