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
  | 'documents'
  | 'requests'
  | 'security'
  | 'mySites'
  | 'lists';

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
  /** Other pages that belong to this item (e.g. each list under Lists). */
  activeAlso?: string[];
}

export type ListIcon =
  | 'employeeTypes'
  | 'siteWorkTypes'
  | 'machineCategories'
  | 'supplierTypes'
  | 'materials'
  | 'contractTypes'
  | 'expenseTypes';

/** The lookup lists, reached from the Master data page instead of the menu (owner, 2026-11-29). */
export const LISTS: { href: string; label: string; icon: ListIcon }[] = [
  { href: '/admin/employee-types', label: t.nav.employeeTypes, icon: 'employeeTypes' },
  { href: '/admin/site-work-types', label: t.nav.siteWorkTypes, icon: 'siteWorkTypes' },
  { href: '/admin/machine-categories', label: t.nav.machineCategories, icon: 'machineCategories' },
  { href: '/admin/supplier-types', label: t.nav.supplierTypes, icon: 'supplierTypes' },
  { href: '/admin/materials', label: t.nav.materials, icon: 'materials' },
  { href: '/admin/contract-types', label: t.nav.contractTypes, icon: 'contractTypes' },
  { href: '/admin/expense-types', label: t.nav.expenseTypes, icon: 'expenseTypes' },
];

export const LISTS_HREF = '/admin/master-data';

const under = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

/** Whether a menu item is the current page (or owns it). */
export function isNavItemActive(item: NavItem, pathname: string): boolean {
  if (pathname === item.href || (!item.exact && pathname.startsWith(`${item.href}/`))) return true;
  return (item.activeAlso ?? []).some((h) => under(pathname, h));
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
      {
        href: '/machines',
        label: t.nav.machines,
        icon: 'machines',
        roles: ['ADMIN'],
        activeAlso: ['/machine-hires'],
      },
      { href: '/documents', label: t.nav.documents, icon: 'documents', roles: ['ADMIN'] },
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
        href: '/admin/company-profile',
        label: t.nav.companyProfile,
        icon: 'documents',
        roles: ['ADMIN'],
      },
      {
        href: LISTS_HREF,
        label: t.nav.lists,
        icon: 'lists',
        roles: ['ADMIN'],
        activeAlso: LISTS.map((l) => l.href),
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

const BOTTOM_BAR_PAGES = ['/dashboard', '/sites', '/attendance', '/payroll'];
const BOTTOM_BAR_SLOTS = 4;

/**
 * Splits a menu for the phone: up to four pages in the bottom bar and the rest under "More".
 * A menu of five or fewer fits in the bar whole.
 */
export function bottomNav(sections: NavSection[]): { bar: NavItem[]; more: NavSection[] } {
  const items = sections.flatMap((s) => s.items);
  if (items.length <= BOTTOM_BAR_SLOTS + 1) return { bar: items, more: [] };
  const daily = BOTTOM_BAR_PAGES.flatMap((href) => items.filter((i) => i.href === href));
  const others = items.filter((i) => !daily.includes(i));
  const bar = [...daily, ...others].slice(0, BOTTOM_BAR_SLOTS);
  const more = sections
    .map((s) => ({ ...s, items: s.items.filter((i) => !bar.includes(i)) }))
    .filter((s) => s.items.length > 0);
  return { bar, more };
}

/** Titles for pages that are not in the menu, for the breadcrumb trail. */
const EXTRA_TITLES: Record<string, string> = {
  '/account/password': t.account.changePassword,
  '/account/sessions': t.account.sessions,
};

/** Breadcrumb for the current path: Home › <page>. */
export function breadcrumbFor(pathname: string): { label: string; href?: string }[] {
  const list = LISTS.find((l) => under(pathname, l.href));
  if (list)
    return [
      { label: t.nav.home, href: '/dashboard' },
      { label: t.nav.lists, href: LISTS_HREF },
      { label: list.label },
    ];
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
