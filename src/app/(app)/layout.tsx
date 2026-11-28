import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { SIDEBAR_COOKIE } from '@/lib/ui-prefs';
import { redirect } from 'next/navigation';
import { requirePageRole } from '@/server/auth/require-role';
import { getSession } from '@/server/auth/session';
import { logoutAction } from '../(auth)/actions';

export default async function AppLayout({ children }: { children: ReactNode }) {
  // A client belongs in the portal and never sees the staff app.
  if ((await getSession())?.role === 'CLIENT') redirect('/portal');
  // Each page checks its own role too; the layout only needs a signed-in staff user.
  const user = await requirePageRole([], { allowPendingPasswordChange: true });
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === '1';
  return (
    <AppShell
      initialCollapsed={collapsed}
      user={{
        fullName: user.fullName,
        username: user.username,
        role: user.role,
        mustChangePassword: user.mustChangePassword,
      }}
      logoutAction={logoutAction}
    >
      {children}
    </AppShell>
  );
}
