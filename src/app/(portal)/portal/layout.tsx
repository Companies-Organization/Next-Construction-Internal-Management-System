import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { PortalShell } from '@/components/layout/PortalShell';
import { SIDEBAR_COOKIE } from '@/lib/ui-prefs';
import { requirePageClient } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { getPortalClientName, listPortalSites } from '@/server/services/portal.service';
import { portalLogoutAction } from '@/app/(auth)/actions';

/** Everything under /portal needs a signed-in client; staff get "No access". */
export default async function PortalLayout({ children }: { children: ReactNode }) {
  const user = await requirePageClient({ allowPendingPasswordChange: true });
  const ds = await getDataSource();
  const [clientName, sites] = await Promise.all([
    getPortalClientName(ds, user.clientId),
    user.mustChangePassword ? Promise.resolve([]) : listPortalSites(ds, user.clientId),
  ]);
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === '1';
  return (
    <PortalShell
      user={{
        fullName: user.fullName,
        username: user.username,
        mustChangePassword: user.mustChangePassword,
      }}
      clientName={clientName}
      sites={sites.map((s) => ({ id: s.id, name: s.name }))}
      initialCollapsed={collapsed}
      logoutAction={portalLogoutAction}
    >
      {children}
    </PortalShell>
  );
}
