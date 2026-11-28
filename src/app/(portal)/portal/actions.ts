'use server';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { submitPaymentRequestSchema } from '@/lib/validation/payment-request';
import { runAction } from '@/server/actions/safe-action';
import { requireClient } from '@/server/auth/require-role';
import { getClientIp } from '@/server/auth/session';
import { getDataSource } from '@/server/db/data-source';
import { submitPaymentRequest } from '@/server/services/payment-request.service';

/** A client says "I paid" and attaches the slip. The client is the signed-in one, never a field. */
export async function submitPaymentRequestAction(
  raw: unknown,
): Promise<ActionResult<{ id: string }>> {
  return runAction(submitPaymentRequestSchema, raw, async (input) => {
    const user = await requireClient();
    const actor = {
      id: user.id,
      fullName: user.fullName,
      role: user.role,
      ip: await getClientIp(),
    };
    const saved = await submitPaymentRequest(await getDataSource(), user.clientId, input, actor);
    revalidatePath(`/portal/sites/${input.siteId}`);
    revalidatePath('/portal');
    return saved;
  });
}
