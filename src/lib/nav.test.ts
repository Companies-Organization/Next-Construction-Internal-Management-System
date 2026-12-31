import { describe, expect, it } from 'vitest';
import { bottomNav, breadcrumbFor, isNavItemActive, LISTS, NAV, navForRole } from './nav';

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
  it('shows Documents and Company letterhead to the admin only', () => {
    expect(hrefs('ADMIN')).toContain('/documents');
    expect(hrefs('ADMIN')).toContain('/admin/company-profile');
    for (const role of ['MANAGER', 'ACCOUNTANT', 'SITE_SUPERVISOR', 'CLIENT'] as const) {
      expect(hrefs(role)).not.toContain('/documents');
      expect(hrefs(role)).not.toContain('/admin/company-profile');
    }
  });
  it('gives breadcrumbs for document pages', () => {
    expect(breadcrumbFor('/documents/abc').map((c) => c.label)).toEqual([
      'Home',
      'Documents',
      'Details',
    ]);
    expect(breadcrumbFor('/admin/company-profile').map((c) => c.label)).toEqual([
      'Home',
      'Company letterhead',
    ]);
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

describe('Master data (owner, 2026-11-29: one menu item for the seven lookup lists)', () => {
  const admin = () =>
    navForRole('ADMIN')
      .find((s) => s.label === 'Administration')
      ?.items.map((i) => i.href);

  it('shows Users, Security log, Company letterhead and Master data under Administration', () => {
    expect(admin()).toEqual([
      '/admin/users',
      '/admin/security-log',
      '/admin/company-profile',
      '/admin/master-data',
    ]);
  });

  it('lists the seven lookup pages on the Master data page, none in the menu', () => {
    expect(LISTS.map((l) => l.href)).toEqual([
      '/admin/employee-types',
      '/admin/site-work-types',
      '/admin/machine-categories',
      '/admin/supplier-types',
      '/admin/materials',
      '/admin/contract-types',
      '/admin/expense-types',
    ]);
    const inMenu = NAV.flatMap((s) => s.items.map((i) => i.href));
    for (const l of LISTS) expect(inMenu).not.toContain(l.href);
  });

  it('keeps Master data highlighted while one of its lists is open', () => {
    const lists = NAV.flatMap((s) => s.items).find((i) => i.href === '/admin/master-data')!;
    expect(isNavItemActive(lists, '/admin/master-data')).toBe(true);
    expect(isNavItemActive(lists, '/admin/materials')).toBe(true);
    expect(isNavItemActive(lists, '/admin/users')).toBe(false);
  });

  it('gives Home › Master data › <list> breadcrumbs', () => {
    expect(breadcrumbFor('/admin/master-data').map((c) => c.label)).toEqual([
      'Home',
      'Master data',
    ]);
    expect(breadcrumbFor('/admin/materials')).toEqual([
      { label: 'Home', href: '/dashboard' },
      { label: 'Master data', href: '/admin/master-data' },
      { label: 'Materials' },
    ]);
  });

  it('is for the admin only', () => {
    for (const role of ['MANAGER', 'ACCOUNTANT', 'SITE_SUPERVISOR', 'CLIENT'] as const)
      expect(navForRole(role).flatMap((s) => s.items.map((i) => i.href))).not.toContain(
        '/admin/master-data',
      );
  });
});

describe('bottomNav (phone)', () => {
  const view = (role: Parameters<typeof navForRole>[0]) => {
    const { bar, more } = bottomNav(navForRole(role));
    return { bar: bar.map((i) => i.href), more: more.flatMap((s) => s.items.map((i) => i.href)) };
  };

  it('puts the admin’s four daily pages in the bar and every other page under More', () => {
    const { bar, more } = view('ADMIN');
    expect(bar).toEqual(['/dashboard', '/sites', '/attendance', '/payroll']);
    const all = navForRole('ADMIN').flatMap((s) => s.items.map((i) => i.href));
    expect([...bar, ...more].sort()).toEqual([...all].sort());
    expect(bottomNav(navForRole('ADMIN')).more.every((s) => s.items.length > 0)).toBe(true);
  });

  it('shows a short menu whole, with no More', () => {
    expect(view('SITE_SUPERVISOR')).toEqual({ bar: ['/my-sites'], more: [] });
  });

  it('fills the bar in menu order when the daily pages are not there', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f'].map((k) => ({
      href: `/${k}`,
      label: k,
      icon: 'sites' as const,
      roles: [],
    }));
    const { bar, more } = bottomNav([{ items }]);
    expect(bar.map((i) => i.href)).toEqual(['/a', '/b', '/c', '/d']);
    expect(more[0]?.items.map((i) => i.href)).toEqual(['/e', '/f']);
  });

  it('is empty when there is no menu', () => {
    expect(bottomNav([])).toEqual({ bar: [], more: [] });
  });
});
