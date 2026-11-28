'use client';
import type { ReactNode } from 'react';
import type { NavSection } from '@/lib/nav';
import { t } from '@/lib/strings/en';
import { AppShell, type AccountLink, type Crumb } from './AppShell';

export interface PortalNavSite {
  id: string;
  name: string;
}

const P = t.portal;
const HOME = '/portal';
const PASSWORD = '/portal/account/password';

const ACCOUNT_LINKS: AccountLink[] = [
  { href: PASSWORD, label: P.changePassword, icon: 'password' },
];

export function portalSections(sites: PortalNavSite[]): NavSection[] {
  const home: NavSection = {
    items: [{ href: HOME, label: P.mySites, icon: 'dashboard', roles: [], exact: true }],
  };
  if (sites.length === 0) return [home];
  return [
    home,
    {
      label: P.projectsMenu,
      items: sites.map((s) => ({
        href: `${HOME}/sites/${s.id}`,
        label: s.name,
        icon: 'sites',
        roles: [],
      })),
    },
  ];
}

export function portalCrumbs(pathname: string, sites: PortalNavSite[]): Crumb[] {
  if (pathname === HOME) return [{ label: P.mySites }];
  const home = { label: P.mySites, href: HOME };
  if (pathname === PASSWORD) return [home, { label: P.changePassword }];
  const id = pathname.match(/^\/portal\/sites\/([^/]+)/)?.[1];
  const site = sites.find((s) => s.id === id);
  return [home, { label: site?.name ?? P.notFoundTitle }];
}

/**
 * The portal's frame: the same sidebar, logo and header as the staff app, with the client's
 * own menu (their projects) and account links. Nothing links into the staff app.
 */
export function PortalShell({
  user,
  clientName,
  sites,
  initialCollapsed,
  logoutAction,
  children,
}: {
  user: { fullName: string; username: string; mustChangePassword: boolean };
  clientName: string;
  sites: PortalNavSite[];
  initialCollapsed: boolean;
  logoutAction: () => Promise<void>;
  children: ReactNode;
}) {
  return (
    <AppShell
      user={{ ...user, role: 'CLIENT' }}
      initialCollapsed={initialCollapsed}
      logoutAction={logoutAction}
      sections={portalSections(sites)}
      crumbsFor={(pathname) => portalCrumbs(pathname, sites)}
      accountLinks={ACCOUNT_LINKS}
      userCaption={clientName && clientName !== user.fullName ? clientName : P.brand}
    >
      {children}
    </AppShell>
  );
}
