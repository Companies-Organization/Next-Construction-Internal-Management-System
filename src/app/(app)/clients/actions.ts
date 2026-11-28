'use server';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { clientSchema, updateClientSchema } from '@/lib/validation/client';
import { idSchema } from '@/lib/validation/employee';
import {
  createPortalUserSchema,
  portalUserActiveSchema,
  portalUserIdSchema,
} from '@/lib/validation/portal-user';
import { listQuerySchema, type ListResult } from '@/lib/validation/list-query';
import { actorFor } from '@/server/actions/actor';
import { runAction } from '@/server/actions/safe-action';
import { requireRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import * as clients from '@/server/services/client.service';
import * as portalUsers from '@/server/services/portal-user.service';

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

// ---------- Client portal sign-ins ----------

/** The generated password is in this answer only: it is shown once and never stored in clear. */
export interface PortalCredentials {
  user: portalUsers.PortalUserRow;
  password: string;
}

export async function createPortalUserAction(
  raw: unknown,
): Promise<ActionResult<PortalCredentials>> {
  return runAction(createPortalUserSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    const created = await portalUsers.createPortalUser(await getDataSource(), input, actor);
    revalidatePath(`/clients/${input.clientId}`);
    return created;
  });
}

export async function resetPortalUserPasswordAction(
  raw: unknown,
): Promise<ActionResult<PortalCredentials>> {
  return runAction(portalUserIdSchema, raw, async ({ id }) => {
    const actor = await actorFor(ROLES);
    const done = await portalUsers.resetPortalUserPassword(await getDataSource(), id, actor);
    revalidatePath(`/clients/${done.user.clientId}`);
    return done;
  });
}

export async function setPortalUserActiveAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(portalUserActiveSchema, raw, async ({ id, isActive }) => {
    const actor = await actorFor(ROLES);
    const row = await portalUsers.setPortalUserActive(await getDataSource(), id, isActive, actor);
    revalidatePath(`/clients/${row.clientId}`);
    return undefined;
  });
}
