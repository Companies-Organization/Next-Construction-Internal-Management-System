'use server';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { companyProfileSchema } from '@/lib/validation/document';
import { actorFor } from '@/server/actions/actor';
import { runAction } from '@/server/actions/safe-action';
import { getDataSource } from '@/server/db/data-source';
import { saveCompanyProfile } from '@/server/services/company-profile.service';

const ROLES = ['ADMIN'] as const;

export async function saveCompanyProfileAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(companyProfileSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    await saveCompanyProfile(await getDataSource(), input, actor);
    revalidatePath('/admin/company-profile');
    return undefined;
  });
}
