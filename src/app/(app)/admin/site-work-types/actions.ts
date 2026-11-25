'use server';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { listQuerySchema, type ListResult } from '@/lib/validation/list-query';
import { lookupSchema, updateLookupSchema } from '@/lib/validation/lookup';
import { idSchema } from '@/lib/validation/employee';
import { actorFor } from '@/server/actions/actor';
import { runAction } from '@/server/actions/safe-action';
import { requireRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import * as lookups from '@/server/services/lookup.service';
import { SITE_WORK_TYPES as DEF } from '@/server/services/lookups';

const ROLES = ['ADMIN'] as const;
const PATH = '/admin/site-work-types';

export async function listSiteWorkTypeAction(
  raw: unknown,
): Promise<ActionResult<ListResult<lookups.LookupRow>>> {
  return runAction(listQuerySchema, raw, async (q) => {
    await requireRole(ROLES);
    return lookups.queryLookupRows(await lookups.listLookup(await getDataSource(), DEF), q);
  });
}

export async function createSiteWorkTypeAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(lookupSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    await lookups.createLookup(await getDataSource(), DEF, input, actor);
    revalidatePath(PATH);
    return undefined;
  });
}

export async function updateSiteWorkTypeAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(updateLookupSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    await lookups.updateLookup(await getDataSource(), DEF, input, actor);
    revalidatePath(PATH);
    return undefined;
  });
}

export async function deleteSiteWorkTypeAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(idSchema, raw, async ({ id }) => {
    const actor = await actorFor(ROLES);
    await lookups.deleteLookup(await getDataSource(), DEF, id, actor);
    revalidatePath(PATH);
    return undefined;
  });
}
