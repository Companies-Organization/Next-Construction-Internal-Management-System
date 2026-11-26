import 'server-only';
import { forbidden, redirect } from 'next/navigation';
import type { Role } from '@/lib/auth/roles';
import { ForbiddenError, UnauthorizedError } from './errors';
import { isRoleAllowed } from './policy';
import { getSession, type SessionUser } from './session';

interface RequireOptions {
  /** Allow users who still have to change their password (only the change-password flow). */
  allowPendingPasswordChange?: boolean;
}

/**
 * For server actions and route handlers: throws if not signed in or not allowed.
 * Pass no roles to accept any signed-in user. ADMIN always passes.
 */
export async function requireRole(
  roles: readonly Role[] = [],
  opts: RequireOptions = {},
): Promise<SessionUser> {
  const user = await getSession();
  if (!user) throw new UnauthorizedError();
  if (user.mustChangePassword && !opts.allowPendingPasswordChange) {
    throw new ForbiddenError('You must change your password first.');
  }
  if (roles.length > 0 && !isRoleAllowed(user.role, roles)) throw new ForbiddenError();
  return user;
}

/** For pages and layouts: redirects instead of throwing. */
export async function requirePageRole(
  roles: readonly Role[] = [],
  opts: RequireOptions = {},
): Promise<SessionUser> {
  const user = await getSession();
  if (!user) redirect('/login');
  if (user.mustChangePassword && !opts.allowPendingPasswordChange) redirect('/account/password');
  // Answers 403 and renders app/forbidden.tsx (experimental.authInterrupts).
  if (roles.length > 0 && !isRoleAllowed(user.role, roles)) forbidden();
  return user;
}
