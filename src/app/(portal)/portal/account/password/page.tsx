import Alert from '@mui/material/Alert';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import type { Metadata } from 'next';
import { ChangePasswordForm } from '@/app/(app)/account/password/ChangePasswordForm';
import { PageHeader } from '@/components/layout/PageHeader';
import { t } from '@/lib/strings/en';
import { requirePageClient } from '@/server/auth/require-role';

export const metadata: Metadata = { title: t.portal.password.title };

export default async function PortalPasswordPage() {
  const user = await requirePageClient({ allowPendingPasswordChange: true });
  return (
    <>
      <PageHeader title={t.portal.password.title} />
      <Card sx={{ maxWidth: 480 }}>
        <CardContent>
          {user.mustChangePassword ? (
            <Alert severity="info" sx={{ mb: 2 }}>
              {t.portal.password.subtitle}
            </Alert>
          ) : null}
          <ChangePasswordForm redirectTo="/portal" />
        </CardContent>
      </Card>
    </>
  );
}
