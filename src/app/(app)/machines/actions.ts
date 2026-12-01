'use server';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { idSchema } from '@/lib/validation/employee';
import { listQuerySchema, type ListResult } from '@/lib/validation/list-query';
import {
  createMachineSchema,
  maintenanceSchema,
  moveMachineSchema,
  statusChangeSchema,
  updateMachineSchema,
} from '@/lib/validation/machine';
import { actorFor } from '@/server/actions/actor';
import { runAction } from '@/server/actions/safe-action';
import { requireRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import * as machines from '@/server/services/machine.service';

/** Machinery is Admin-only for now; other roles get their own access later. */
const ROLES = ['ADMIN'] as const;

export async function listMachinesAction(
  raw: unknown,
): Promise<ActionResult<ListResult<machines.MachineRow>>> {
  return runAction(listQuerySchema, raw, async (q) => {
    await requireRole(ROLES);
    return machines.listMachines(await getDataSource(), q);
  });
}

export async function createMachineAction(
  raw: unknown,
): Promise<ActionResult<{ id: string; machineNo: string }>> {
  return runAction(createMachineSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    const created = await machines.createMachine(await getDataSource(), input, actor);
    revalidatePath('/machines');
    revalidatePath('/sites/[id]', 'page');
    revalidatePath('/dashboard');
    return created;
  });
}

export async function updateMachineAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(updateMachineSchema, raw, async ({ id, ...input }) => {
    const actor = await actorFor(ROLES);
    await machines.updateMachine(await getDataSource(), id, input, actor);
    revalidatePath(`/machines/${id}`);
    revalidatePath('/sites/[id]', 'page');
    revalidatePath('/dashboard');
    return undefined;
  });
}

export async function deleteMachineAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(idSchema, raw, async ({ id }) => {
    const actor = await actorFor(ROLES);
    await machines.deleteMachine(await getDataSource(), id, actor);
    revalidatePath('/machines');
    return undefined;
  });
}

export async function moveMachineAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(moveMachineSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    await machines.moveMachine(await getDataSource(), input, actor);
    revalidatePath(`/machines/${input.machineId}`);
    return undefined;
  });
}

export async function addMaintenanceAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(maintenanceSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    await machines.addMaintenance(await getDataSource(), input, actor);
    revalidatePath(`/machines/${input.machineId}`);
    return undefined;
  });
}

export async function changeStatusAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(statusChangeSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    await machines.changeStatus(await getDataSource(), input, actor);
    revalidatePath(`/machines/${input.machineId}`);
    return undefined;
  });
}
