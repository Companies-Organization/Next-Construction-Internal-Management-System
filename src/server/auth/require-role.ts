import 'server-only';
import { forbidden, redirect } from 'next/navigation';
import type { Role } from '@/lib/auth/roles';
import { ForbiddenError, UnauthorizedError } from './errors';
import { isRoleAllowed } from './policy';
import { CLIENT_SIGN_IN, passwordPathFor, STAFF_SIGN_IN } from './redirect';
import { getSession, type SessionUser } from './session';

interface RequireOptions {
  /** Allow users who still have to change their password (only the change-password flow). */
  allowPendingPasswordChange?: boolean;
}

/**
 * For server actions and route handlers: throws if not signed in or not allowed.
 * Pass no roles to accept any signed-in **staff** user (never a client). ADMIN passes every
 * staff check. Pass `ANY_ROLE` for account self-service that clients may use too.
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
  if (!isRoleAllowed(user.role, roles)) throw new ForbiddenError();
  return user;
}

/** For pages and layouts: redirects instead of throwing. */
export async function requirePageRole(
  roles: readonly Role[] = [],
  opts: RequireOptions = {},
): Promise<SessionUser> {
  const user = await getSession();
  if (!user) redirect(STAFF_SIGN_IN);
  if (user.mustChangePassword && !opts.allowPendingPasswordChange)
    redirect(passwordPathFor(user.role));
  // Answers 403 and renders app/forbidden.tsx (experimental.authInterrupts).
  if (!isRoleAllowed(user.role, roles)) forbidden();
  return user;
}

/** A signed-in portal user and the client they belong to. */
export type ClientUser = SessionUser & { role: 'CLIENT'; clientId: string };

const isClientUser = (u: SessionUser): u is ClientUser => u.role === 'CLIENT' && !!u.clientId;

/**
 * For portal actions and routes: only a CLIENT with a client. ADMIN and every staff role are
 * refused. Scope every query by the returned `clientId`, never by an id from the request alone.
 */
export async function requireClient(opts: RequireOptions = {}): Promise<ClientUser> {
  const user = await getSession();
  if (!user) throw new UnauthorizedError();
  if (!isClientUser(user)) throw new ForbiddenError();
  if (user.mustChangePassword && !opts.allowPendingPasswordChange) {
    throw new ForbiddenError('You must change your password first.');
  }
  return user;
}

/** For portal pages and layouts: redirects to sign-in or the password page, answers 403 to staff. */
export async function requirePageClient(opts: RequireOptions = {}): Promise<ClientUser> {
  const user = await getSession();
  if (!user) redirect(CLIENT_SIGN_IN);
  if (!isClientUser(user)) forbidden();
  if (user.mustChangePassword && !opts.allowPendingPasswordChange)
    redirect(passwordPathFor('CLIENT'));
  return user;
}
