import { ANY_ROLE } from '@/lib/auth/roles';
import { requireRole } from '@/server/auth/require-role';
import { api, json, preflight } from '@/server/http/api';

export const dynamic = 'force-dynamic';
export const OPTIONS = preflight;

/** GET /api/auth/me — the signed-in user (cookie or Bearer token). */
export const GET = api(async () => {
  const u = await requireRole(ANY_ROLE, { allowPendingPasswordChange: true });
  return json({
    id: u.id,
    username: u.username,
    fullName: u.fullName,
    email: u.email,
    role: u.role,
    mustChangePassword: u.mustChangePassword,
  });
});
