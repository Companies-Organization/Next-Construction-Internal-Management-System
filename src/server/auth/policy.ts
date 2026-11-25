import type { Role } from '@/lib/auth/roles';

/** ADMIN may do everything. Other roles must be listed explicitly. */
export function isRoleAllowed(role: Role, allowed: readonly Role[]): boolean {
  return role === 'ADMIN' || allowed.includes(role);
}
