import CameraAltOutlined from '@mui/icons-material/CameraAltOutlined';
import PhoneOutlined from '@mui/icons-material/PhoneOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import UploadFileOutlined from '@mui/icons-material/UploadFileOutlined';
import Box from '@mui/material/Box';
import MuiLink from '@mui/material/Link';
import Typography from '@mui/material/Typography';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LinkButton } from '@/components/LinkButton';
import { BrandMark } from '@/components/layout/BrandMark';
import { formatPhone } from '@/lib/phone';
import { t } from '@/lib/strings/en';
import { postLoginPath, STAFF_SIGN_IN } from '@/server/auth/redirect';
import { getSession } from '@/server/auth/session';
import { getDataSource } from '@/server/db/data-source';
import { getCompanyProfile } from '@/server/services/company-profile.service';
import { LoginForm } from '../../login/LoginForm';

const P = t.auth.portal;

export const metadata: Metadata = { title: P.signInTitle };

const FEATURE_ICONS = [CameraAltOutlined, ReceiptLongOutlined, UploadFileOutlined];

/** Phone numbers for help, from the company letterhead (none until it is filled in). */
async function helpPhones(): Promise<string[]> {
  try {
    return (await getCompanyProfile(await getDataSource()))?.phones ?? [];
  } catch {
    return [];
  }
}

/** The clients' own sign-in page (owner, 2026-11-29); staff use /login. */
export default async function PortalLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const session = await getSession();
  const { next } = await searchParams;
  if (session) redirect(postLoginPath(session, next));
  const phones = await helpPhones();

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
            <Typography
              variant="overline"
              component="p"
              align="center"
              color="secondary.dark"
              sx={{ fontWeight: 600, letterSpacing: '0.12em' }}
            >
              {P.title}
            </Typography>
            <Typography variant="h1" align="center">
              {P.signInTitle}
            </Typography>
            <Typography
              color="text.secondary"
              align="center"
              sx={{ mt: 1, mb: 4, fontSize: '0.9375rem' }}
            >
              {P.welcome}
            </Typography>
            <LoginForm next={next} audience="client" />
            {phones.length ? (
              <Box
                sx={{
                  mt: 3,
                  p: 2,
                  borderRadius: 3,
                  bgcolor: 'secondary.lighter',
                  display: 'flex',
                  gap: 1.5,
                  alignItems: 'flex-start',
                }}
              >
                <PhoneOutlined sx={{ color: 'secondary.dark', mt: 0.25 }} fontSize="small" />
                <Box>
                  <Typography variant="subtitle2">{P.help}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {P.callUs}{' '}
                    {phones.map((p, i) => (
                      <span key={p}>
                        {i > 0 ? ', ' : ''}
                        <MuiLink href={`tel:${p}`} underline="hover">
                          {formatPhone(p)}
                        </MuiLink>
                      </span>
                    ))}
                  </Typography>
                </Box>
              </Box>
            ) : null}
            <Box sx={{ mt: 3, textAlign: 'center' }}>
              <LinkButton href={STAFF_SIGN_IN} variant="text" size="small" color="inherit">
                {t.auth.toStaffPage}
              </LinkButton>
            </Box>
          </Box>
        </Box>
        <Typography variant="body2" color="text.secondary" align="center" sx={{ mt: 4 }}>
          {t.auth.footer(new Date().getFullYear())}
        </Typography>
      </Box>

      {/* What the portal offers: shown beside the form, and below it on phones. */}
      <Box
        component="aside"
        aria-label={P.title}
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: 'secondary.lighter',
          px: { xs: 2.5, sm: 4, md: 6 },
          py: 6,
          textAlign: 'center',
        }}
      >
        <Box sx={{ display: { xs: 'none', md: 'block' } }} aria-hidden>
          <BrandMark size={64} />
        </Box>
        <Typography
          variant="h4"
          component="p"
          sx={{ mt: 3, maxWidth: 420, color: 'brandInk', fontWeight: 600 }}
        >
          {P.brandLine}
        </Typography>
        <Box
          sx={{ mt: 5, display: 'grid', gap: 1.5, width: '100%', maxWidth: 440, textAlign: 'left' }}
        >
          {P.features.map((f, i) => {
            const Icon = FEATURE_ICONS[i] ?? CameraAltOutlined;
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
                    bgcolor: i === 1 ? 'primary.lighter' : 'secondary.lighter',
                    color: i === 1 ? 'primary.main' : 'secondary.dark',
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
