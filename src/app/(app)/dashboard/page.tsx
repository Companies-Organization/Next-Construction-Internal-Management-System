import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/layout/PageHeader';
import { ROLE_LABELS } from '@/lib/auth/roles';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { getDashboard } from '@/server/services/dashboard.service';
import { DashboardView } from './DashboardView';

export const metadata: Metadata = { title: t.dashboard.title };

export default async function DashboardPage() {
  const user = await requirePageRole();
  // A site supervisor has no company figures: their home is My sites.
  if (user.role === 'SITE_SUPERVISOR') redirect('/my-sites');
  const header = (
    <PageHeader title={t.dashboard.welcome(user.fullName)} subtitle={ROLE_LABELS[user.role]} />
  );
  // Company figures are admin-only until roles get their own permissions.
  if (user.role !== 'ADMIN')
    return (
      <>
        {header}
        <Card sx={{ p: 2.5 }}>
          <Typography color="text.secondary">{t.dashboard.limited}</Typography>
        </Card>
      </>
    );
  const data = await getDashboard(await getDataSource());
  return (
    <>
      {header}
      <DashboardView data={data} />
    </>
  );
}
