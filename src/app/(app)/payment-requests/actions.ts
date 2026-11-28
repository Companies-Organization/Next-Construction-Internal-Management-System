'use server';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { listQuerySchema, type ListResult } from '@/lib/validation/list-query';
import {
  approvePaymentRequestSchema,
  rejectPaymentRequestSchema,
} from '@/lib/validation/payment-request';
import { actorFor } from '@/server/actions/actor';
import { runAction } from '@/server/actions/safe-action';
import { requireRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import * as requests from '@/server/services/payment-request.service';

const ROLES = ['ADMIN'] as const;

export async function listPaymentRequestsAction(
  raw: unknown,
): Promise<ActionResult<ListResult<requests.PaymentRequestRow>>> {
  return runAction(listQuerySchema, raw, async (q) => {
    await requireRole(ROLES);
    return requests.listPaymentRequests(await getDataSource(), q);
  });
}

export async function approvePaymentRequestAction(
  raw: unknown,
): Promise<ActionResult<{ receiptNo: string }>> {
  return runAction(approvePaymentRequestSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    const done = await requests.approvePaymentRequest(await getDataSource(), input, actor);
    revalidatePath('/payment-requests');
    revalidatePath('/dashboard');
    return { receiptNo: done.receiptNo };
  });
}

export async function rejectPaymentRequestAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(rejectPaymentRequestSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    await requests.rejectPaymentRequest(await getDataSource(), input, actor);
    revalidatePath('/payment-requests');
    revalidatePath('/dashboard');
    return undefined;
  });
}
