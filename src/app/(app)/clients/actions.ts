'use server';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { clientSchema, updateClientSchema } from '@/lib/validation/client';
import { idSchema } from '@/lib/validation/employee';
import { listQuerySchema, type ListResult } from '@/lib/validation/list-query';
import { actorFor } from '@/server/actions/actor';
import { runAction } from '@/server/actions/safe-action';
import { requireRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import * as clients from '@/server/services/client.service';

/** Clients are Admin-only for now; other roles get their own access later. */
const ROLES = ['ADMIN'] as const;

export async function listClientsAction(
  raw: unknown,
): Promise<ActionResult<ListResult<clients.ClientRow>>> {
  return runAction(listQuerySchema, raw, async (q) => {
    await requireRole(ROLES);
    return clients.listClients(await getDataSource(), q);
  });
}

export async function createClientAction(
  raw: unknown,
): Promise<ActionResult<{ id: string; clientNo: string }>> {
  return runAction(clientSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    const created = await clients.createClient(await getDataSource(), input, actor);
    revalidatePath('/clients');
    return created;
  });
}

export async function updateClientAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(updateClientSchema, raw, async ({ id, ...input }) => {
    const actor = await actorFor(ROLES);
    await clients.updateClient(await getDataSource(), id, input, actor);
    revalidatePath(`/clients/${id}`);
    return undefined;
  });
}

export async function deleteClientAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(idSchema, raw, async ({ id }) => {
    const actor = await actorFor(ROLES);
    await clients.deleteClient(await getDataSource(), id, actor);
    revalidatePath('/clients');
    return undefined;
  });
}
