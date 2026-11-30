import { describe, expect, it } from 'vitest';
import {
  homeFor,
  passwordPathFor,
  postLoginPath,
  safeNext,
  signInPathFor,
  signInPathForRole,
} from './redirect';

describe('postLoginPath', () => {
  it('sends staff to the dashboard and clients to the portal', () => {
    expect(postLoginPath({ role: 'ADMIN', mustChangePassword: false })).toBe('/dashboard');
    expect(postLoginPath({ role: 'CLIENT', mustChangePassword: false })).toBe('/portal');
  });
  it('sends anyone who must change the password to their own password page', () => {
    expect(postLoginPath({ role: 'MANAGER', mustChangePassword: true }, '/sites')).toBe(
      '/account/password',
    );
    expect(postLoginPath({ role: 'CLIENT', mustChangePassword: true }, '/portal')).toBe(
      '/portal/account/password',
    );
    expect(passwordPathFor('CLIENT')).toBe('/portal/account/password');
  });
  it('goes to the requested page when it is allowed for the role', () => {
    expect(postLoginPath({ role: 'ADMIN', mustChangePassword: false }, '/sites/1')).toBe(
      '/sites/1',
    );
    expect(postLoginPath({ role: 'CLIENT', mustChangePassword: false }, '/portal/sites/1')).toBe(
      '/portal/sites/1',
    );
  });
});

describe('safeNext', () => {
  it('refuses staff paths for a client', () => {
    for (const p of ['/dashboard', '/sites', '/clients/1', '/account/password', '/admin/users'])
      expect(safeNext('CLIENT', p)).toBe('/portal');
  });
  it('refuses portal paths for staff', () => {
    for (const p of ['/portal', '/portal/sites/1', '/portal?x=1'])
      expect(safeNext('ADMIN', p)).toBe('/dashboard');
    // a different path that merely starts with the same letters is fine
    expect(safeNext('ADMIN', '/portals')).toBe('/portals');
  });
  it('refuses other sites, protocol-relative, backslash and api paths', () => {
    for (const role of ['ADMIN', 'CLIENT'] as const) {
      const home = role === 'ADMIN' ? '/dashboard' : '/portal';
      for (const p of [
        '//evil.com',
        '/\\evil.com',
        'https://evil.com',
        '/api/files',
        '',
        undefined,
      ])
        expect(safeNext(role, p)).toBe(home);
    }
  });
});

describe('site supervisor', () => {
  it('lives in My sites', () => {
    expect(homeFor('SITE_SUPERVISOR')).toBe('/my-sites');
    expect(postLoginPath({ role: 'SITE_SUPERVISOR', mustChangePassword: false })).toBe('/my-sites');
    expect(homeFor('MANAGER')).toBe('/dashboard');
  });
  it('must change the password on the staff password page first', () => {
    expect(postLoginPath({ role: 'SITE_SUPERVISOR', mustChangePassword: true }, '/my-sites')).toBe(
      '/account/password',
    );
  });
  it('keeps a requested page only inside My sites and the account pages', () => {
    for (const p of ['/my-sites', '/my-sites/abc', '/account/password', '/account/sessions'])
      expect(safeNext('SITE_SUPERVISOR', p)).toBe(p);
  });
  it('sends every other path home: staff pages, the dashboard, the portal, other sites', () => {
    for (const p of [
      '/dashboard',
      '/sites',
      '/sites/1',
      '/payroll',
      '/admin/users',
      '/portal',
      '/my-sitesx',
      '/my-sites-other',
      '//evil.com',
      '/api/files',
      undefined,
    ])
      expect(safeNext('SITE_SUPERVISOR', p)).toBe('/my-sites');
  });
  it('leaves other staff roles able to open ordinary staff paths', () => {
    expect(safeNext('MANAGER', '/sites')).toBe('/sites');
    expect(safeNext('MANAGER', '/my-sites')).toBe('/my-sites');
  });
});

describe('signInPathFor', () => {
  it('sends a signed-out visitor of a portal page to the client sign-in page', () => {
    expect(signInPathFor('/portal')).toBe('/portal/login');
    expect(signInPathFor('/portal/sites/abc?x=1')).toBe('/portal/login');
  });

  it('sends everyone else to the staff sign-in page', () => {
    expect(signInPathFor('/dashboard')).toBe('/login');
    expect(signInPathFor('/portalish')).toBe('/login');
    expect(signInPathFor(undefined)).toBe('/login');
  });

  it('knows each role’s sign-in page', () => {
    expect(signInPathForRole('CLIENT')).toBe('/portal/login');
    expect(signInPathForRole('ADMIN')).toBe('/login');
    expect(signInPathForRole('SITE_SUPERVISOR')).toBe('/login');
  });
});
