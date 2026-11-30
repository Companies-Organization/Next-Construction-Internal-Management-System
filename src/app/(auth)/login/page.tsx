import BuildOutlined from '@mui/icons-material/BuildOutlined';
import EngineeringOutlined from '@mui/icons-material/EngineeringOutlined';
import PaymentsOutlined from '@mui/icons-material/PaymentsOutlined';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LinkButton } from '@/components/LinkButton';
import { BrandMark } from '@/components/layout/BrandMark';
import { t } from '@/lib/strings/en';
import { CLIENT_SIGN_IN, postLoginPath } from '@/server/auth/redirect';
import { getSession } from '@/server/auth/session';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = { title: t.auth.signInTitle };

const FEATURE_ICONS = [BuildOutlined, EngineeringOutlined, PaymentsOutlined];

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const session = await getSession();
  const { next } = await searchParams;
  if (session) redirect(postLoginPath(session, next));

  return (
    <Box
      sx={{
        minHeight: '100dvh',
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
      }}
    >
      <Box
        component="main"
        sx={{ display: 'flex', flexDirection: 'column', px: { xs: 2.5, sm: 4 }, py: 4 }}
      >
        <Box sx={{ display: { xs: 'flex', md: 'none' }, justifyContent: 'center', mb: 4 }}>
          <BrandMark size={44} />
        </Box>
        <Box sx={{ flex: 1, display: 'grid', placeItems: 'center' }}>
          <Box sx={{ width: '100%', maxWidth: 400 }}>
            <Typography variant="h1" align="center">
              {t.auth.signInTitle}
            </Typography>
            <Typography
              color="text.secondary"
              align="center"
              sx={{ mt: 1, mb: 4, fontSize: '0.9375rem' }}
            >
              {t.auth.welcome}
            </Typography>
            <LoginForm next={next} />
            <Box sx={{ mt: 3, textAlign: 'center' }}>
              <LinkButton href={CLIENT_SIGN_IN} variant="text">
                {t.auth.toClientPage}
              </LinkButton>
            </Box>
          </Box>
        </Box>
        <Typography variant="body2" color="text.secondary" align="center" sx={{ mt: 4 }}>
          {t.auth.footer(new Date().getFullYear())}
        </Typography>
      </Box>

      <Box
        aria-hidden
        sx={{
          display: { xs: 'none', md: 'flex' },
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: 'primary.lighter',
          px: 6,
          py: 6,
          textAlign: 'center',
        }}
      >
        <BrandMark size={64} />
        <Typography color="text.secondary" sx={{ mt: 2.5, maxWidth: 420, fontSize: '0.9375rem' }}>
          {t.auth.brandLine}
        </Typography>
        <Box
          sx={{ mt: 5, display: 'grid', gap: 1.5, width: '100%', maxWidth: 440, textAlign: 'left' }}
        >
          {t.auth.features.map((f, i) => {
            const Icon = FEATURE_ICONS[i] ?? BuildOutlined;
            return (
              <Box
                key={f.title}
                sx={{
                  display: 'flex',
                  gap: 2,
                  alignItems: 'flex-start',
                  p: 2,
                  bgcolor: 'background.paper',
                  border: 1,
                  borderColor: 'divider',
                  borderRadius: 3,
                }}
              >
                <Box
                  sx={{
                    width: 40,
                    height: 40,
                    borderRadius: 2,
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                    bgcolor: i === 1 ? 'secondary.lighter' : 'primary.lighter',
                    color: i === 1 ? 'secondary.dark' : 'primary.main',
                  }}
                >
                  <Icon fontSize="small" />
                </Box>
                <Box>
                  <Typography variant="subtitle1">{f.title}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {f.body}
                  </Typography>
                </Box>
              </Box>
            );
          })}
        </Box>
      </Box>
    </Box>
  );
}
