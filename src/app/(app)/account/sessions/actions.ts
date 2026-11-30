'use server';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import type { ActionResult } from '@/lib/action-result';
import { runAction } from '@/server/actions/safe-action';
import { AppError } from '@/server/auth/errors';
import { signInPathForRole } from '@/server/auth/redirect';
import { requireRole } from '@/server/auth/require-role';
import { clearAuthCookies, getClientIp } from '@/server/auth/session';
import { getDataSource } from '@/server/db/data-source';
import { signOutEverywhere, signOutOwnSession } from '@/server/services/auth.service';

/** Sign out one of your other devices. */
export async function signOutSessionAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(z.object({ sessionId: z.uuid() }), raw, async ({ sessionId }) => {
    const user = await requireRole([], { allowPendingPasswordChange: true });
    if (sessionId === user.sessionId) throw new AppError('Use “Sign out” to end this session.');
    const ok = await signOutOwnSession(await getDataSource(), user, sessionId, await getClientIp());
    if (!ok) throw new AppError('That session has already ended.');
    return undefined;
  });
}

/** Sign out of every device, this one included. */
export async function signOutEverywhereAction(): Promise<void> {
  const user = await requireRole([], { allowPendingPasswordChange: true });
  await signOutEverywhere(await getDataSource(), user, await getClientIp());
  await clearAuthCookies();
  redirect(signInPathForRole(user.role));
}
