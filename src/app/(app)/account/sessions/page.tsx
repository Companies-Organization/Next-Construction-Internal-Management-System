import type { Metadata } from 'next';
import { t } from '@/lib/strings/en';
import { requirePageRole } from '@/server/auth/require-role';
import { env } from '@/server/config/env';
import { getDataSource } from '@/server/db/data-source';
import { listSessions } from '@/server/services/token.service';
import { SessionsView } from './SessionsView';

export const metadata: Metadata = { title: t.sessions.title };

export default async function Page() {
  const user = await requirePageRole([], { allowPendingPasswordChange: true });
  const sessions = await listSessions(await getDataSource(), user.id, user.sessionId);
  const e = env();
  return (
    <SessionsView
      sessions={sessions}
      rules={t.sessions.rules(e.ACCESS_TOKEN_MINUTES, e.REFRESH_TOKEN_DAYS, e.SESSION_MAX_DAYS)}
    />
  );
}
