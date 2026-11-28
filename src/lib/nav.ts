import type { Role } from '@/lib/auth/roles';
import { t } from '@/lib/strings/en';

export type NavIcon =
  | 'dashboard'
  | 'users'
  | 'employees'
  | 'clients'
  | 'types'
  | 'sites'
  | 'machines'
  | 'attendance'
  | 'payroll'
  | 'suppliers'
  | 'deliveries'
  | 'requests'
  | 'security'
  | 'mySites';

export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
  /** Empty = every signed-in role. ADMIN always sees everything. */
  roles: Role[];
  /** Only a site supervisor's menu has it (not even the admin's): it lists their own sites. */
  supervisorOnly?: boolean;
  /** Active only on this exact address, not on the pages under it. */
  exact?: boolean;
}

export interface NavSection {
  label?: string;
  items: NavItem[];
}

export const NAV: NavSection[] = [
  {
    items: [
      {
        href: '/my-sites',
        label: t.nav.mySites,
        icon: 'mySites',
        roles: ['SITE_SUPERVISOR'],
        supervisorOnly: true,
      },
    ],
  },
  {
    label: t.nav.overview,
    items: [{ href: '/dashboard', label: t.nav.dashboard, icon: 'dashboard', roles: [] }],
  },
  {
    label: t.nav.projects,
    items: [
      { href: '/sites', label: t.nav.sites, icon: 'sites', roles: ['ADMIN'] },
      { href: '/attendance', label: t.nav.attendance, icon: 'attendance', roles: ['ADMIN'] },
      { href: '/deliveries', label: t.nav.deliveries, icon: 'deliveries', roles: ['ADMIN'] },
      { href: '/machines', label: t.nav.machines, icon: 'machines', roles: ['ADMIN'] },
    ],
  },
  {
    label: t.nav.people,
    items: [
      { href: '/clients', label: t.nav.clients, icon: 'clients', roles: ['ADMIN'] },
      {
        href: '/payment-requests',
        label: t.nav.paymentRequests,
        icon: 'requests',
        roles: ['ADMIN'],
      },
      { href: '/employees', label: t.nav.employees, icon: 'employees', roles: ['ADMIN'] },
      { href: '/payroll', label: t.nav.payroll, icon: 'payroll', roles: ['ADMIN'] },
      { href: '/suppliers', label: t.nav.suppliers, icon: 'suppliers', roles: ['ADMIN'] },
    ],
  },
  {
    label: t.nav.administration,
    items: [
      { href: '/admin/users', label: t.nav.users, icon: 'users', roles: ['ADMIN'] },
      { href: '/admin/security-log', label: t.nav.securityLog, icon: 'security', roles: ['ADMIN'] },
      {
        href: '/admin/employee-types',
        label: t.nav.employeeTypes,
        icon: 'types',
        roles: ['ADMIN'],
      },
      {
        href: '/admin/site-work-types',
        label: t.nav.siteWorkTypes,
        icon: 'types',
        roles: ['ADMIN'],
      },
      {
        href: '/admin/machine-categories',
        label: t.nav.machineCategories,
        icon: 'types',
        roles: ['ADMIN'],
      },
      {
        href: '/admin/supplier-types',
        label: t.nav.supplierTypes,
        icon: 'types',
        roles: ['ADMIN'],
      },
      {
        href: '/admin/materials',
        label: t.nav.materials,
        icon: 'types',
        roles: ['ADMIN'],
      },
      {
        href: '/admin/contract-types',
        label: t.nav.contractTypes,
        icon: 'types',
        roles: ['ADMIN'],
      },
    ],
  },
];

export function navForRole(role: Role): NavSection[] {
  // A client has no staff menu at all.
  if (role === 'CLIENT') return [];
  const visible = (i: NavItem) => {
    // A supervisor sees only the items made for them; nobody else sees those.
    if (role === 'SITE_SUPERVISOR') return !!i.supervisorOnly;
    if (i.supervisorOnly) return false;
    return role === 'ADMIN' || i.roles.length === 0 || i.roles.includes(role);
  };
  return NAV.map((s) => ({ ...s, items: s.items.filter(visible) })).filter(
    (s) => s.items.length > 0,
  );
}

/** Titles for pages that are not in the menu, for the breadcrumb trail. */
const EXTRA_TITLES: Record<string, string> = {
  '/account/password': t.account.changePassword,
  '/account/sessions': t.account.sessions,
};

/** Breadcrumb for the current path: Home › <page>. */
export function breadcrumbFor(pathname: string): { label: string; href?: string }[] {
  const items = NAV.flatMap((s) => s.items);
  const match = items
    .filter((i) => pathname === i.href || pathname.startsWith(`${i.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const title = match?.label ?? EXTRA_TITLES[pathname];
  if (!title || pathname === '/dashboard') return [{ label: t.nav.home }];
  const home = { label: t.nav.home, href: '/dashboard' };
  if (match && pathname !== match.href) {
    const last = pathname.split('/').pop();
    const leaf =
      last === 'new' ? t.nav.crumbNew : last === 'edit' ? t.nav.crumbEdit : t.nav.crumbDetails;
    return [home, { label: title, href: match.href }, { label: leaf }];
  }
  return [home, { label: title }];
}
