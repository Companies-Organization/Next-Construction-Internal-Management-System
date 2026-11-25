'use server';
import type { ActionResult } from '@/lib/action-result';
import { changePasswordSchema } from '@/lib/validation/auth';
import { runAction } from '@/server/actions/safe-action';
import { requireRole } from '@/server/auth/require-role';
import { getClientIp, setSessionCookie } from '@/server/auth/session';
import { getDataSource } from '@/server/db/data-source';
import { changeOwnPassword } from '@/server/services/user.service';

export async function changePasswordAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(changePasswordSchema, raw, async (input) => {
    const user = await requireRole([], { allowPendingPasswordChange: true });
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
    );
    // Old sessions (other devices) are now invalid; keep this one signed in.
    await setSessionCookie({ sub: user.id, role, tv: tokenVersion, mcp: false });
    return undefined;
  });
}
