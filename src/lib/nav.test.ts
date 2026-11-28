import { describe, expect, it } from 'vitest';
import { breadcrumbFor, navForRole } from './nav';

describe('breadcrumbFor', () => {
  it('builds Home › Section › Leaf for nested pages', () => {
    expect(breadcrumbFor('/clients/abc/edit').map((c) => c.label)).toEqual([
      'Home',
      'Clients',
      'Edit',
    ]);
    expect(breadcrumbFor('/employees/abc').map((c) => c.label)).toEqual([
      'Home',
      'Employees',
      'Details',
    ]);
    expect(breadcrumbFor('/employees/new').map((c) => c.label)).toEqual([
      'Home',
      'Employees',
      'New',
    ]);
  });
  it('handles top-level and unknown pages', () => {
    expect(breadcrumbFor('/clients').map((c) => c.label)).toEqual(['Home', 'Clients']);
    expect(breadcrumbFor('/dashboard').map((c) => c.label)).toEqual(['Home']);
  });
});

describe('navForRole', () => {
  const hrefs = (role: Parameters<typeof navForRole>[0]) =>
    navForRole(role).flatMap((s) => s.items.map((i) => i.href));

  it('shows a site supervisor My sites and nothing else', () => {
    expect(hrefs('SITE_SUPERVISOR')).toEqual(['/my-sites']);
  });
  it('does not show My sites to anyone else', () => {
    for (const role of ['ADMIN', 'MANAGER', 'ACCOUNTANT'] as const)
      expect(hrefs(role)).not.toContain('/my-sites');
    expect(hrefs('CLIENT')).toEqual([]);
  });
  it('keeps the whole menu for the admin', () => {
    expect(hrefs('ADMIN')).toContain('/sites');
    expect(hrefs('ADMIN')).toContain('/dashboard');
  });
  it('gives a breadcrumb for My sites pages', () => {
    expect(breadcrumbFor('/my-sites').map((c) => c.label)).toEqual(['Home', 'My sites']);
    expect(breadcrumbFor('/my-sites/abc').map((c) => c.label)).toEqual([
      'Home',
      'My sites',
      'Details',
    ]);
  });
});
