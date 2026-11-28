/**
 * What happens to a page request whose access token is missing or expired.
 * Used by `src/proxy.ts` and `/api/auth/session-refresh`.
 */
const PARAM = 'session';
const ENDED = 'ended';

const isRead = (method: string) => method === 'GET' || method === 'HEAD';

/**
 * 'refresh': send it to the refresh route (a 307 keeps the method and the form data).
 * 'pass': a submit that already tried and could not be refreshed goes to its server action,
 * which answers "Please sign in again." Pages are never opened this way.
 */
export function expiredTokenAction(method: string, params: URLSearchParams): 'refresh' | 'pass' {
  return !isRead(method) && params.get(PARAM) === ENDED ? 'pass' : 'refresh';
}

/** The same path, marked so the proxy lets the submit through instead of looping. */
export function markSessionEnded(path: string): string {
  return `${path}${path.includes('?') ? '&' : '?'}${PARAM}=${ENDED}`;
}
