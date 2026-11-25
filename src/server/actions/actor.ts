import 'server-only';
import type { Role } from '@/lib/auth/roles';
import { requireRole } from '@/server/auth/require-role';
import { getClientIp } from '@/server/auth/session';
import type { Actor } from '@/server/services/types';

/** Checks the role and returns the acting user for services (audit, createdBy). */
export async function actorFor(roles: readonly Role[]): Promise<Actor> {
  const u = await requireRole(roles);
  return { id: u.id, fullName: u.fullName, role: u.role, ip: await getClientIp() };
}
