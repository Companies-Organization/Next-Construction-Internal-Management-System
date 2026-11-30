import { describe, expect, it } from 'vitest';
import { buildCsp, newNonce } from './security-headers';

describe('CSP', () => {
  it('makes a different nonce each time', () => {
    expect(newNonce()).not.toBe(newNonce());
    expect(newNonce()).toMatch(/^[A-Za-z0-9+/]{22}==$/);
  });

  it('locks scripts to the nonce in production', () => {
    const csp = buildCsp('abc', false);
    expect(csp).toContain(`script-src 'self' 'nonce-abc' 'strict-dynamic'`);
    // A nonce in style-src would make browsers ignore 'unsafe-inline' for MUI's styles.
    expect(csp).toContain(`style-src 'self' 'unsafe-inline'`);
    expect(csp).not.toMatch(/style-src[^;]*nonce/);
    expect(csp).toContain(`frame-ancestors 'none'`);
    expect(csp).toContain(`object-src 'none'`);
    // PDFs are shown from blob: URLs the page made itself; nothing else may be framed.
    expect(csp).toContain('frame-src blob:;');
    expect(csp).toContain('upgrade-insecure-requests');
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
  });

  it('allows what the dev server needs only in development', () => {
    const csp = buildCsp('abc', true);
    expect(csp).toContain(`script-src 'self' 'unsafe-inline' 'unsafe-eval'`);
    expect(csp).toContain('ws:');
    expect(csp).not.toContain('upgrade-insecure-requests');
  });
});
