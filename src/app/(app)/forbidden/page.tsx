import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import type { Metadata } from 'next';
import { LinkButton } from '@/components/LinkButton';
import { PageHeader } from '@/components/layout/PageHeader';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';

export const metadata: Metadata = { title: t.forbidden.title };

export default async function ForbiddenPage() {
  await requirePageRole();
  return (
    <>
      <PageHeader title={t.forbidden.title} />
      <Card>
        <CardContent>
          <Typography sx={{ mb: 2 }}>{t.forbidden.body}</Typography>
          <LinkButton href="/dashboard" variant="contained">
            {t.common.backToDashboard}
          </LinkButton>
        </CardContent>
      </Card>
    </>
  );
}
