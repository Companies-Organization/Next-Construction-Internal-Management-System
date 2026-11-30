import type { Role } from '@/lib/auth/roles';

export const STAFF_HOME = '/dashboard';
export const PORTAL_HOME = '/portal';
export const SUPERVISOR_HOME = '/my-sites';
export {
  CLIENT_SIGN_IN,
  signInPathFor,
  signInPathForRole,
  STAFF_SIGN_IN,
} from '@/lib/auth/sign-in-paths';

export const homeFor = (role: Role): string =>
  role === 'CLIENT' ? PORTAL_HOME : role === 'SITE_SUPERVISOR' ? SUPERVISOR_HOME : STAFF_HOME;

export const passwordPathFor = (role: Role): string =>
  role === 'CLIENT' ? '/portal/account/password' : '/account/password';

const isUnder = (p: string, base: string): boolean =>
  p === base || p.startsWith(`${base}/`) || p.startsWith(`${base}?`);
const isPortalPath = (p: string): boolean => isUnder(p, PORTAL_HOME);
/** The only places a site supervisor may be sent after signing in. */
const isSupervisorPath = (p: string): boolean =>
  isUnder(p, SUPERVISOR_HOME) || isUnder(p, '/account');

/**
 * Only same-site relative paths of the user's own area are allowed as a post-login destination:
 * clients stay in the portal, staff stay out of it, supervisors stay in My sites and their account.
 */
export function safeNext(role: Role, next: string | undefined): string {
  const home = homeFor(role);
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\'))
    return home;
  if (next.startsWith('/api/')) return home;
  if (isPortalPath(next) !== (role === 'CLIENT')) return home;
  if (role === 'SITE_SUPERVISOR' && !isSupervisorPath(next)) return home;
  return next;
}

/** Where a user goes right after signing in (or when opening the sign-in page while signed in). */
export function postLoginPath(
  user: { role: Role; mustChangePassword: boolean },
  next?: string,
): string {
  return user.mustChangePassword ? passwordPathFor(user.role) : safeNext(user.role, next);
}
