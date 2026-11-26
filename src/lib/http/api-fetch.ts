'use client';

/**
 * fetch() for this app's /api routes from the browser:
 * - sends the CSRF token (double-submit) on state-changing requests;
 * - if the access token has expired (401), refreshes once and retries.
 */
const CSRF_COOKIE = 'nc_csrf';

export function csrfToken(): string {
  const m = document.cookie.match(new RegExp(`(?:^|; )${CSRF_COOKIE}=([^;]*)`));
  return m ? decodeURIComponent(m[1]!) : '';
}

let refreshing: Promise<boolean> | null = null;

/** Refreshes the session once, shared by every caller (and every tab, via a Web Lock). */
export function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    const run = async () => {
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: { 'X-CSRF-Token': csrfToken() },
        credentials: 'same-origin',
      });
      // 409: another tab refreshed a moment ago; its new cookies are already ours.
      return res.ok || res.status === 409;
    };
    try {
      return 'locks' in navigator
        ? await navigator.locks.request('nc-session-refresh', run)
        : await run();
    } catch {
      return false;
    } finally {
      setTimeout(() => (refreshing = null), 0);
    }
  })();
  return refreshing;
}

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const send = () => {
    const headers = new Headers(init.headers);
    const method = (init.method ?? 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') headers.set('X-CSRF-Token', csrfToken());
    return fetch(input, { ...init, headers, credentials: 'same-origin' });
  };
  const res = await send();
  if (res.status !== 401 || input.startsWith('/api/auth/')) return res;
  return (await refreshSession()) ? send() : res;
}
