'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { ActionResult } from '@/lib/action-result';
import { hireDaySchema } from '@/lib/validation/machine-hire';
import { taskDoneSchema } from '@/lib/validation/site-plan';
import {
  createProgressSchema,
  labourCountQuerySchema,
  updateProgressSchema,
} from '@/lib/validation/site-progress';
import { actorFor } from '@/server/actions/actor';
import { runAction } from '@/server/actions/safe-action';
import { getDataSource } from '@/server/db/data-source';
import * as hires from '@/server/services/machine-hire.service';
import * as plan from '@/server/services/site-plan.service';
import * as progress from '@/server/services/site-progress.service';

/**
 * What the admin and a site supervisor both do: mark plan tasks done and write the daily
 * progress. ADMIN always passes; a supervisor passes only for the site they supervise, which the
 * services check against the database. Plan changes and removals are admin-only
 * (`sites/actions.ts`).
 */
const ROLES = ['SITE_SUPERVISOR'] as const;

export async function setTaskDoneAction(raw: unknown): Promise<ActionResult<plan.PlanTaskView>> {
  return runAction(taskDoneSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    return plan.setTaskDone(await getDataSource(), input, actor);
  });
}

export async function createProgressAction(
  raw: unknown,
): Promise<ActionResult<progress.ProgressView>> {
  return runAction(createProgressSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    return progress.createProgress(await getDataSource(), input, actor);
  });
}

export async function updateProgressAction(
  raw: unknown,
): Promise<ActionResult<progress.ProgressView>> {
  return runAction(updateProgressSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    return progress.updateProgress(await getDataSource(), input, actor);
  });
}

/** The labourers marked present or on a half day that day: the form's starting number. */
export async function labourCountAction(raw: unknown): Promise<ActionResult<number>> {
  return runAction(labourCountQuerySchema, raw, async ({ siteId, workDate }) => {
    const actor = await actorFor(ROLES);
    return progress.defaultLabourCount(await getDataSource(), siteId, workDate, actor);
  });
}

/** The day sheets of the rented machines (per day used) on a site. A supervisor gets no money. */
export async function hireDaySheetsAction(raw: unknown): Promise<ActionResult<hires.DaySheet[]>> {
  return runAction(z.object({ siteId: z.uuid() }), raw, async ({ siteId }) => {
    const actor = await actorFor(ROLES);
    return hires.listDaySheets(await getDataSource(), actor, siteId);
  });
}

/** Tick or untick a day a rented machine worked. The service checks the site and the 7-day window. */
export async function setHireDayAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(hireDaySchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    await hires.setHireDay(await getDataSource(), input, actor);
    revalidatePath(`/machine-hires/${input.hireId}`);
    revalidatePath('/sites/[id]', 'page');
    revalidatePath('/suppliers/[id]', 'page');
    revalidatePath('/dashboard');
    return undefined;
  });
}
