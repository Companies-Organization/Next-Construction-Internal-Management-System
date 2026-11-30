// No server-only / DB imports: used by the proxy.

/** Per-request nonce for scripts and <style> tags. */
export function newNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

/**
 * Content-Security-Policy. Scripts must carry this request's nonce ('strict-dynamic' lets
 * Next.js load its own chunks), so injected scripts never run. Styles allow inline: MUI and
 * the dev server add <style> tags at run time (no nonce may be listed for styles, or browsers
 * would ignore 'unsafe-inline'). Nothing may frame the app, and the app frames only its own PDFs; forms post only to itself.
 */
export function buildCsp(nonce: string, dev: boolean): string {
  return [
    `default-src 'self'`,
    // The dev server injects its live-reload scripts without a nonce, so development
    // uses a looser script rule; production is nonce-only.
    dev
      ? `script-src 'self' 'unsafe-inline' 'unsafe-eval'`
      : `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' blob: data:`,
    `font-src 'self' data:`,
    `connect-src 'self'${dev ? ' ws: wss:' : ''}`,
    `worker-src 'self' blob:`,
    // PDFs open in a dialog from blob: URLs the page made itself; nothing else is framed.
    `frame-src blob:`,
    `frame-ancestors 'none'`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    ...(dev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}
