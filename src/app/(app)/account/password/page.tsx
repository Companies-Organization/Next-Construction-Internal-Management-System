import Alert from '@mui/material/Alert';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/PageHeader';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { ChangePasswordForm } from './ChangePasswordForm';

export const metadata: Metadata = { title: t.account.changePassword };

export default async function ChangePasswordPage() {
  const user = await requirePageRole([], { allowPendingPasswordChange: true });
  return (
    <>
      <PageHeader title={t.account.changePassword} />
      <Card sx={{ maxWidth: 480 }}>
        <CardContent>
          {user.mustChangePassword ? (
            <Alert severity="info" sx={{ mb: 2 }}>
              {t.account.mustChangeNotice}
            </Alert>
          ) : null}
          <ChangePasswordForm />
        </CardContent>
      </Card>
    </>
  );
}
