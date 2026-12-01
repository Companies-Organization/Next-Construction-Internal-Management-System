'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { ActionResult } from '@/lib/action-result';
import { idSchema } from '@/lib/validation/employee';
import { listQuerySchema, type ListResult } from '@/lib/validation/list-query';
import {
  finalTotalSchema,
  hireSchema,
  returnedSchema,
  updateHireSchema,
} from '@/lib/validation/machine-hire';
import { reasonSchema } from '@/lib/validation/payroll';
import { actorFor } from '@/server/actions/actor';
import { runAction } from '@/server/actions/safe-action';
import { requireRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import * as hires from '@/server/services/machine-hire.service';

/** Admin-only: rented machines are money (supplier bills). Supervisors only tick days (site-work). */
const ROLES = ['ADMIN'] as const;

/** What changes when a hire changes: its page, the lists that show it and the money totals. */
function refresh(hireId?: string) {
  if (hireId) revalidatePath(`/machine-hires/${hireId}`);
  revalidatePath('/machines');
  revalidatePath('/sites/[id]', 'page');
  revalidatePath('/suppliers/[id]', 'page');
  revalidatePath('/dashboard');
}

export async function listHiresAction(
  raw: unknown,
): Promise<ActionResult<ListResult<hires.HireRow>>> {
  return runAction(listQuerySchema, raw, async (q) => {
    await requireRole(ROLES);
    return hires.listHires(await getDataSource(), q);
  });
}

export async function hireFormOptionsAction(
  raw: unknown,
): Promise<ActionResult<hires.HireFormOptions>> {
  return runAction(z.object({}), raw, async () => {
    await requireRole(ROLES);
    return hires.hireFormOptions(await getDataSource());
  });
}

export async function createHireAction(
  raw: unknown,
): Promise<ActionResult<{ id: string; hireNo: string }>> {
  return runAction(hireSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    const res = await hires.createHire(await getDataSource(), input, actor);
    refresh();
    return res;
  });
}

export async function updateHireAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(updateHireSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    await hires.updateHire(await getDataSource(), input, actor);
    refresh(input.id);
    return undefined;
  });
}

export async function voidHireAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(reasonSchema, raw, async ({ id, reason }) => {
    const actor = await actorFor(ROLES);
    await hires.voidHire(await getDataSource(), id, reason, actor);
    refresh(id);
    return undefined;
  });
}

export async function markHireReturnedAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(returnedSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    await hires.markHireReturned(await getDataSource(), input, actor);
    refresh(input.id);
    return undefined;
  });
}

export async function undoHireReturnedAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(idSchema, raw, async ({ id }) => {
    const actor = await actorFor(ROLES);
    await hires.undoHireReturned(await getDataSource(), id, actor);
    refresh(id);
    return undefined;
  });
}

export async function setHireFinalTotalAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(finalTotalSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    await hires.setHireFinalTotal(await getDataSource(), input, actor);
    refresh(input.id);
    return undefined;
  });
}
