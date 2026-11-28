'use server';
import { redirect } from 'next/navigation';
import type { ActionResult } from '@/lib/action-result';
import { loginSchema } from '@/lib/validation/auth';
import { runAction } from '@/server/actions/safe-action';
import { AppError } from '@/server/auth/errors';
import { postLoginPath } from '@/server/auth/redirect';
import {
  clearAuthCookies,
  getClientInfo,
  getClientIp,
  getSession,
  refreshCookie,
  setAuthCookies,
  tokenSettings,
} from '@/server/auth/session';
import { getDataSource } from '@/server/db/data-source';
import { signIn, signInError, signOutSession } from '@/server/services/auth.service';

/** The sign-in form. Same rules as POST /api/auth/login (Next.js checks the origin). */
export async function loginAction(raw: unknown): Promise<ActionResult<{ redirectTo: string }>> {
  return runAction(loginSchema, raw, async (input) => {
    const outcome = await signIn(
      await getDataSource(),
      input.identifier,
      input.password,
      await getClientInfo(),
      tokenSettings(),
    );
    if (!outcome.ok) throw new AppError(signInError(outcome).message);
    await setAuthCookies(outcome.pair);
    return { redirectTo: postLoginPath(outcome.user, input.next) };
  });
}

export async function logoutAction(): Promise<void> {
  // Server actions don't receive the refresh cookie (it is limited to /api/auth),
  // so the session is found from the access token.
  await signOutSession(await getDataSource(), {
    user: await getSession(),
    refreshToken: await refreshCookie(),
    ip: await getClientIp(),
  });
  await clearAuthCookies();
  redirect('/login');
}
