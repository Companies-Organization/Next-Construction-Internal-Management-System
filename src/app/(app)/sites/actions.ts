'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { ActionResult } from '@/lib/action-result';
import { idSchema } from '@/lib/validation/employee';
import { listQuerySchema, type ListResult } from '@/lib/validation/list-query';
import {
  paymentPlanSchema,
  paymentSchema,
  siteSchema,
  updateSiteSchema,
  variationSchema,
  voidPaymentSchema,
} from '@/lib/validation/site';
import {
  deletePlanTaskSchema,
  planTaskSchema,
  updatePlanTaskSchema,
} from '@/lib/validation/site-plan';
import { deleteProgressSchema } from '@/lib/validation/site-progress';
import { actorFor } from '@/server/actions/actor';
import { runAction } from '@/server/actions/safe-action';
import { requireRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import * as costs from '@/server/services/site-costs.service';
import * as plan from '@/server/services/site-plan.service';
import * as progress from '@/server/services/site-progress.service';
import * as sites from '@/server/services/site.service';

/** Sites and client money are Admin-only for now; other roles get their own access later. */
const ROLES = ['ADMIN'] as const;

export async function listSitesAction(
  raw: unknown,
): Promise<ActionResult<ListResult<sites.SiteRow>>> {
  return runAction(listQuerySchema, raw, async (q) => {
    await requireRole(ROLES);
    return sites.listSites(await getDataSource(), q);
  });
}

export async function createSiteAction(
  raw: unknown,
): Promise<ActionResult<{ id: string; siteNo: string }>> {
  return runAction(siteSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    const created = await sites.createSite(await getDataSource(), input, actor);
    revalidatePath('/sites');
    return created;
  });
}

export async function updateSiteAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(updateSiteSchema, raw, async ({ id, ...input }) => {
    const actor = await actorFor(ROLES);
    await sites.updateSite(await getDataSource(), id, input, actor);
    revalidatePath(`/sites/${id}`);
    return undefined;
  });
}

export async function deleteSiteAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(idSchema, raw, async ({ id }) => {
    const actor = await actorFor(ROLES);
    await sites.deleteSite(await getDataSource(), id, actor);
    revalidatePath('/sites');
    return undefined;
  });
}

export async function savePaymentPlanAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(paymentPlanSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    await sites.savePaymentPlan(await getDataSource(), input, actor);
    revalidatePath(`/sites/${input.siteId}`);
    return undefined;
  });
}

export async function addVariationAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(variationSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    await sites.addVariation(await getDataSource(), input, actor);
    revalidatePath(`/sites/${input.siteId}`);
    return undefined;
  });
}

export async function deleteVariationAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(idSchema, raw, async ({ id }) => {
    const actor = await actorFor(ROLES);
    await sites.deleteVariation(await getDataSource(), id, actor);
    return undefined;
  });
}

const sitePaymentsQuery = listQuerySchema.extend({ siteId: z.uuid() });

export async function listSitePaymentsAction(
  raw: unknown,
): Promise<ActionResult<ListResult<sites.PaymentRow>>> {
  return runAction(sitePaymentsQuery, raw, async ({ siteId, ...q }) => {
    await requireRole(ROLES);
    return sites.listPayments(await getDataSource(), q, { siteId });
  });
}

export async function recordPaymentAction(
  raw: unknown,
): Promise<ActionResult<{ id: string; receiptNo: string }>> {
  return runAction(paymentSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    const saved = await sites.recordPayment(await getDataSource(), input, actor);
    revalidatePath(`/sites/${input.siteId}`);
    return saved;
  });
}

export async function voidPaymentAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(voidPaymentSchema, raw, async ({ id, reason }) => {
    const actor = await actorFor(ROLES);
    await sites.voidPayment(await getDataSource(), id, reason, actor);
    return undefined;
  });
}

export async function getSiteReportAction(raw: unknown): Promise<ActionResult<costs.SiteReport>> {
  return runAction(idSchema, raw, async ({ id }) => {
    await requireRole(ROLES);
    return costs.getSiteReport(await getDataSource(), id);
  });
}

// ---------- Work plan and daily progress: the admin's own changes ----------
// Marking tasks done and saving progress is shared with supervisors: `site-work/actions.ts`.

export async function createPlanTaskAction(raw: unknown): Promise<ActionResult<plan.PlanTaskView>> {
  return runAction(planTaskSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    return plan.createPlanTask(await getDataSource(), input, actor);
  });
}

export async function updatePlanTaskAction(raw: unknown): Promise<ActionResult<plan.PlanTaskView>> {
  return runAction(updatePlanTaskSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    return plan.updatePlanTask(await getDataSource(), input, actor);
  });
}

export async function deletePlanTaskAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(deletePlanTaskSchema, raw, async ({ id }) => {
    const actor = await actorFor(ROLES);
    await plan.deletePlanTask(await getDataSource(), id, actor);
    return undefined;
  });
}

export async function deleteProgressAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(deleteProgressSchema, raw, async ({ id }) => {
    const actor = await actorFor(ROLES);
    await progress.deleteProgress(await getDataSource(), id, actor);
    return undefined;
  });
}
