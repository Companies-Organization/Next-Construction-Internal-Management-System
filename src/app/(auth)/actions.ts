'use server';
import { redirect } from 'next/navigation';
import type { ActionResult } from '@/lib/action-result';
import { loginSchema } from '@/lib/validation/auth';
import { runAction } from '@/server/actions/safe-action';
import { AppError } from '@/server/auth/errors';
import {
  CLIENT_SIGN_IN,
  postLoginPath,
  signInPathForRole,
  STAFF_SIGN_IN,
} from '@/server/auth/redirect';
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
import {
  signIn,
  signInError,
  signOutSession,
  type SignInAudience,
} from '@/server/services/auth.service';

function signInFor(audience: SignInAudience) {
  return (raw: unknown): Promise<ActionResult<{ redirectTo: string }>> =>
    runAction(loginSchema, raw, async (input) => {
      const outcome = await signIn(
        await getDataSource(),
        input.identifier,
        input.password,
        await getClientInfo(),
        tokenSettings(),
        audience,
      );
      if (!outcome.ok) throw new AppError(signInError(outcome).message);
      await setAuthCookies(outcome.pair);
      return { redirectTo: postLoginPath(outcome.user, input.next) };
    });
}

/** The staff sign-in form (/login). Same rules as POST /api/auth/login, but staff only. */
export async function loginAction(raw: unknown): Promise<ActionResult<{ redirectTo: string }>> {
  return signInFor('staff')(raw);
}

/** The client sign-in form (/portal/login): clients only. */
export async function portalLoginAction(
  raw: unknown,
): Promise<ActionResult<{ redirectTo: string }>> {
  return signInFor('client')(raw);
}

export async function logoutAction(): Promise<void> {
  // Server actions don't receive the refresh cookie (it is limited to /api/auth),
  // so the session is found from the access token.
  const user = await endSession();
  redirect(user ? signInPathForRole(user.role) : STAFF_SIGN_IN);
}

/** Sign out from the portal: always back to the client sign-in page, even if the session had ended. */
export async function portalLogoutAction(): Promise<void> {
  await endSession();
  redirect(CLIENT_SIGN_IN);
}

async function endSession() {
  const user = await getSession();
  await signOutSession(await getDataSource(), {
    user,
    refreshToken: await refreshCookie(),
    ip: await getClientIp(),
  });
  await clearAuthCookies();
  return user;
}
