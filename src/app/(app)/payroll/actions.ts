'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { ActionResult } from '@/lib/action-result';
import { listQuerySchema, type ListResult } from '@/lib/validation/list-query';
import {
  advanceSchema,
  createPayRunSchema,
  payAllSchema,
  payPeriodSchema,
  reasonSchema,
  wagePaymentSchema,
} from '@/lib/validation/payroll';
import { actorFor } from '@/server/actions/actor';
import { runAction } from '@/server/actions/safe-action';
import { requireRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import * as pay from '@/server/services/payroll.service';

/** Admin-only for now. */
const ROLES = ['ADMIN'] as const;

export async function listPayRunsAction(
  raw: unknown,
): Promise<ActionResult<ListResult<pay.PayRunRow>>> {
  return runAction(listQuerySchema, raw, async (q) => {
    await requireRole(ROLES);
    return pay.listPayRuns(await getDataSource(), q);
  });
}

export async function listAdvancesAction(
  raw: unknown,
): Promise<ActionResult<ListResult<pay.AdvanceRow>>> {
  return runAction(listQuerySchema, raw, async (q) => {
    await requireRole(ROLES);
    return pay.listAdvances(await getDataSource(), q);
  });
}

export async function previewPayRunAction(raw: unknown): Promise<ActionResult<pay.PreviewRow[]>> {
  return runAction(payPeriodSchema, raw, async ({ periodFrom, periodTo }) => {
    await requireRole(ROLES);
    return pay.previewPayRun(await getDataSource(), periodFrom, periodTo);
  });
}

export async function createPayRunAction(
  raw: unknown,
): Promise<ActionResult<{ id: string; payRunNo: string }>> {
  return runAction(createPayRunSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    const res = await pay.createPayRun(await getDataSource(), input, actor);
    revalidatePath('/payroll');
    return res;
  });
}

export async function cancelPayRunAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(reasonSchema, raw, async ({ id, reason }) => {
    const actor = await actorFor(ROLES);
    await pay.cancelPayRun(await getDataSource(), id, reason, actor);
    revalidatePath(`/payroll/${id}`);
    return undefined;
  });
}

export async function recordWagePaymentAction(
  raw: unknown,
): Promise<ActionResult<{ paymentNo: string }>> {
  return runAction(wagePaymentSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    return pay.recordWagePayment(await getDataSource(), input, actor);
  });
}

export async function payAllRemainingAction(
  raw: unknown,
): Promise<ActionResult<{ count: number; total: string }>> {
  return runAction(payAllSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    return pay.payAllRemaining(await getDataSource(), input, actor);
  });
}

export async function voidWagePaymentAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(reasonSchema, raw, async ({ id, reason }) => {
    const actor = await actorFor(ROLES);
    await pay.voidWagePayment(await getDataSource(), id, reason, actor);
    return undefined;
  });
}

export async function giveAdvanceAction(
  raw: unknown,
): Promise<ActionResult<{ advanceNo: string }>> {
  return runAction(advanceSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    return pay.giveAdvance(await getDataSource(), input, actor);
  });
}

export async function voidAdvanceAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(reasonSchema, raw, async ({ id, reason }) => {
    const actor = await actorFor(ROLES);
    await pay.voidAdvance(await getDataSource(), id, reason, actor);
    return undefined;
  });
}

export async function getPayRunAction(
  raw: unknown,
): Promise<ActionResult<pay.PayRunDetail | null>> {
  return runAction(z.object({ id: z.uuid() }), raw, async ({ id }) => {
    await requireRole(ROLES);
    return pay.getPayRun(await getDataSource(), id);
  });
}

export async function getEmployeePayAction(raw: unknown): Promise<ActionResult<pay.EmployeePay>> {
  return runAction(z.object({ employeeId: z.uuid() }), raw, async ({ employeeId }) => {
    await requireRole(ROLES);
    return pay.getEmployeePay(await getDataSource(), employeeId);
  });
}

export async function advanceEmployeeOptionsAction(
  raw: unknown,
): Promise<ActionResult<Awaited<ReturnType<typeof pay.advanceEmployeeOptions>>>> {
  return runAction(z.object({}), raw, async () => {
    await requireRole(ROLES);
    return pay.advanceEmployeeOptions(await getDataSource());
  });
}

export async function getSiteLabourAction(raw: unknown): Promise<ActionResult<pay.SiteLabour>> {
  return runAction(z.object({ siteId: z.uuid() }), raw, async ({ siteId }) => {
    await requireRole(ROLES);
    return pay.siteLabourCost(await getDataSource(), siteId);
  });
}

export async function wagesOwedAction(raw: unknown): Promise<ActionResult<pay.OwedRow[]>> {
  return runAction(z.object({}), raw, async () => {
    await requireRole(ROLES);
    return pay.wagesOwed(await getDataSource());
  });
}
