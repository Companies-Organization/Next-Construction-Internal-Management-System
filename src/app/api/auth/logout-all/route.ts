import type { NextRequest } from 'next/server';
import { ANY_ROLE } from '@/lib/auth/roles';
import { requireRole } from '@/server/auth/require-role';
import { clearAuthCookies } from '@/server/auth/session';
import { getDataSource } from '@/server/db/data-source';
import { api, clientIp, json, preflight } from '@/server/http/api';
import { signOutEverywhere } from '@/server/services/auth.service';

export const dynamic = 'force-dynamic';
export const OPTIONS = preflight;

/** POST /api/auth/logout-all — ends every sign-in of the current user, on every device. */
export const POST = api(async (req: NextRequest) => {
  const user = await requireRole(ANY_ROLE, { allowPendingPasswordChange: true });
  await signOutEverywhere(await getDataSource(), user, clientIp(req));
  await clearAuthCookies();
  return json({ ok: true });
});
