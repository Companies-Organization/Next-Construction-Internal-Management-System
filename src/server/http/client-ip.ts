// No server-only import: shared by route handlers and server actions.

/**
 * The client's IP. Behind our reverse proxy (Caddy/Nginx), the proxy appends the address
 * it actually saw to X-Forwarded-For, so the LAST entry is the trustworthy one; earlier
 * entries come from the client and can be faked. X-Real-IP (set by the proxy) is used if
 * there is no X-Forwarded-For.
 */
export function clientIpFrom(headers: Headers): string {
  const fwd = headers.get('x-forwarded-for');
  const last = fwd?.split(',').at(-1)?.trim();
  return last || headers.get('x-real-ip')?.trim() || 'unknown';
}
