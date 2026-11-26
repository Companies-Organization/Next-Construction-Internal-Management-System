'use client';
import ComputerOutlined from '@mui/icons-material/ComputerOutlined';
import LogoutOutlined from '@mui/icons-material/LogoutOutlined';
import PhoneIphoneOutlined from '@mui/icons-material/PhoneIphoneOutlined';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { EmptyState } from '@/components/feedback/EmptyState';
import { useConfirm } from '@/components/feedback/ConfirmProvider';
import { useNotify } from '@/components/feedback/NotifyProvider';
import { StatusChip } from '@/components/feedback/StatusChip';
import { PageHeader } from '@/components/layout/PageHeader';
import { formatDateTime } from '@/lib/format';
import { t } from '@/lib/strings/en';
import { describeUserAgent } from '@/lib/user-agent';
import type { SessionRow } from '@/server/services/token.service';
import { signOutEverywhereAction, signOutSessionAction } from './actions';

const S = t.sessions;
const isPhone = (ua: string | null) => !!ua && /iPhone|Android|iPad|Mobile/.test(ua);

export function SessionsView({ sessions, rules }: { sessions: SessionRow[]; rules: string }) {
  const router = useRouter();
  const confirm = useConfirm();
  const notify = useNotify();
  const [pending, start] = useTransition();

  const signOut = async (s: SessionRow) => {
    const device = describeUserAgent(s.userAgent);
    const ok = await confirm({
      title: S.signOut,
      heading: S.confirmOne(device),
      body: S.confirmOneBody,
      confirmLabel: S.signOut,
      destructive: true,
    });
    if (!ok) return;
    const res = await signOutSessionAction({ sessionId: s.sessionId });
    if (!res.ok) return notify.error(res.error);
    notify.success(S.signedOut);
    router.refresh();
  };

  const everywhere = async () => {
    const ok = await confirm({
      title: S.everywhere,
      heading: S.everywhereTitle,
      body: S.everywhereBody,
      confirmLabel: S.everywhere,
      destructive: true,
    });
    if (ok) start(() => void signOutEverywhereAction());
  };

  return (
    <>
      <PageHeader
        title={S.title}
        subtitle={S.subtitle}
        actions={
          <Button
            variant="outlined"
            color="error"
            startIcon={<LogoutOutlined />}
            onClick={() => void everywhere()}
            loading={pending}
          >
            {S.everywhere}
          </Button>
        }
      />
      <Card>
        {sessions.length === 0 ? (
          <EmptyState title={S.empty} />
        ) : (
          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {sessions.map((s) => (
              <Box
                component="li"
                key={s.sessionId}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 2,
                  flexWrap: 'wrap',
                  px: 2.5,
                  py: 2,
                  borderBottom: 1,
                  borderColor: 'divider',
                  '&:last-of-type': { borderBottom: 0 },
                }}
              >
                <Box
                  sx={{
                    width: 44,
                    height: 44,
                    borderRadius: 2,
                    display: 'grid',
                    placeItems: 'center',
                    bgcolor: s.current ? 'primary.lighter' : 'grey50',
                    color: s.current ? 'primary.dark' : 'text.secondary',
                  }}
                  aria-hidden
                >
                  {isPhone(s.userAgent) ? <PhoneIphoneOutlined /> : <ComputerOutlined />}
                </Box>
                <Box sx={{ flex: '1 1 240px', minWidth: 0 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                    <Typography sx={{ fontWeight: 500 }}>
                      {describeUserAgent(s.userAgent)}
                    </Typography>
                    {s.current ? <StatusChip label={S.thisDevice} tone="primary" /> : null}
                  </Box>
                  <Typography variant="body2" color="text.secondary">
                    {S.ip} {s.ip ?? '—'} · {S.signedIn} {formatDateTime(s.startedAt)} ·{' '}
                    {S.lastActive} {formatDateTime(s.lastUsedAt)}
                  </Typography>
                </Box>
                {s.current ? null : (
                  <Button size="small" color="error" onClick={() => void signOut(s)}>
                    {S.signOut}
                  </Button>
                )}
              </Box>
            ))}
          </Box>
        )}
      </Card>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
        {rules}
      </Typography>
    </>
  );
}
