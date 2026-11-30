import type { Role } from './roles';

/** Staff (every role but CLIENT) sign in here; clients at the portal's own page (2026-11-29). */
export const STAFF_SIGN_IN = '/login';
export const CLIENT_SIGN_IN = '/portal/login';

const isPortalPath = (p: string): boolean =>
  p === '/portal' || p.startsWith('/portal/') || p.startsWith('/portal?');

/** The sign-in page for a signed-out visitor of `path`: portal pages use the client page. */
export const signInPathFor = (path: string | undefined): string =>
  path && isPortalPath(path) ? CLIENT_SIGN_IN : STAFF_SIGN_IN;

export const signInPathForRole = (role: Role): string =>
  role === 'CLIENT' ? CLIENT_SIGN_IN : STAFF_SIGN_IN;
