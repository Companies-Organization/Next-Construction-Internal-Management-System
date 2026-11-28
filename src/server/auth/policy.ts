import { isStaffRole, type Role } from '@/lib/auth/roles';

/**
 * Whether `role` passes a check that lists `allowed` roles.
 * - An empty list means "any staff role"; CLIENT (a portal user) is never staff.
 * - CLIENT passes only a list that names CLIENT.
 * - ADMIN passes every staff check, but not a portal-only list (only CLIENT in it).
 */
export function isRoleAllowed(role: Role, allowed: readonly Role[]): boolean {
  if (allowed.length === 0) return isStaffRole(role);
  if (allowed.every((r) => r === 'CLIENT')) return role === 'CLIENT';
  if (role === 'CLIENT') return allowed.includes('CLIENT');
  return role === 'ADMIN' || allowed.includes(role);
}
