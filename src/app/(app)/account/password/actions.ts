'use server';
import type { ActionResult } from '@/lib/action-result';
import { changePasswordSchema } from '@/lib/validation/auth';
import { ANY_ROLE } from '@/lib/auth/roles';
import { runAction } from '@/server/actions/safe-action';
import { requireRole } from '@/server/auth/require-role';
import { getClientIp, setAccessCookie, tokenSettings } from '@/server/auth/session';
import { getDataSource } from '@/server/db/data-source';
import { reissueAccess } from '@/server/services/token.service';
import { changeOwnPassword } from '@/server/services/user.service';

export async function changePasswordAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(changePasswordSchema, raw, async (input) => {
    const user = await requireRole(ANY_ROLE, { allowPendingPasswordChange: true });
    const ds = await getDataSource();
    const actor = {
      id: user.id,
      fullName: user.fullName,
      role: user.role,
      ip: await getClientIp(),
    };
    const { tokenVersion, role } = await changeOwnPassword(
      ds,
      user.id,
      input.currentPassword,
      input.newPassword,
      actor,
      user.sessionId,
    );
    // Every other device is signed out; this one gets a token with the new version.
    const access = await reissueAccess(
      { id: user.id, role, tokenVersion, mustChangePassword: false },
      user.sessionId,
      tokenSettings(),
    );
    await setAccessCookie(access.token, access.expiresAt);
    return undefined;
  });
}
