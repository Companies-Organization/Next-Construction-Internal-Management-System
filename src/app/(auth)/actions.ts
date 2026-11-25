'use server';
import { redirect } from 'next/navigation';
import type { ActionResult } from '@/lib/action-result';
import { t } from '@/lib/strings/en';
import { loginSchema } from '@/lib/validation/auth';
import { runAction } from '@/server/actions/safe-action';
import { AppError } from '@/server/auth/errors';
import { loginIpLimiter } from '@/server/auth/rate-limit';
import {
  clearSessionCookie,
  getClientIp,
  getSession,
  setSessionCookie,
} from '@/server/auth/session';
import { getDataSource } from '@/server/db/data-source';
import { login } from '@/server/services/auth.service';
import { recordAudit } from '@/server/services/audit.service';

/** Only same-site relative paths are allowed as a post-login destination. */
function safeNext(next: string | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\'))
    return '/dashboard';
  return next;
}

export async function loginAction(raw: unknown): Promise<ActionResult<{ redirectTo: string }>> {
  return runAction(loginSchema, raw, async (input) => {
    const ip = await getClientIp();
    const limit = loginIpLimiter.hit(ip);
    if (!limit.allowed) throw new AppError(t.auth.rateLimited);

    const ds = await getDataSource();
    const outcome = await login(ds, input.identifier, input.password, ip);
    if (!outcome.ok) {
      if (outcome.reason === 'locked')
        throw new AppError(t.auth.locked(outcome.retryAfterMinutes ?? 15));
      if (outcome.reason === 'disabled') throw new AppError(t.auth.disabled);
      throw new AppError(t.auth.invalid);
    }
    const { user } = outcome;
    await setSessionCookie({
      sub: user.id,
      role: user.role,
      tv: user.tokenVersion,
      mcp: user.mustChangePassword,
    });
    return { redirectTo: user.mustChangePassword ? '/account/password' : safeNext(input.next) };
  });
}

export async function logoutAction(): Promise<void> {
  const user = await getSession();
  if (user) {
    const ds = await getDataSource();
    await recordAudit(
      ds.manager,
      { id: user.id, fullName: user.fullName, ip: await getClientIp() },
      {
        entityType: 'User',
        entityId: user.id,
        action: 'LOGOUT',
      },
    );
  }
  await clearSessionCookie();
  redirect('/login');
}
