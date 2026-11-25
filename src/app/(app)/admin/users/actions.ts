'use server';
import type { ActionResult } from '@/lib/action-result';
import { listQuerySchema, type ListResult } from '@/lib/validation/list-query';
import {
  createUserSchema,
  resetPasswordSchema,
  setUserActiveSchema,
  updateUserSchema,
} from '@/lib/validation/user';
import { runAction } from '@/server/actions/safe-action';
import { requireRole } from '@/server/auth/require-role';
import { getClientIp } from '@/server/auth/session';
import { getDataSource } from '@/server/db/data-source';
import * as users from '@/server/services/user.service';
import type { Actor } from '@/server/services/types';

const ROLES = ['ADMIN'] as const;

async function adminActor(): Promise<Actor> {
  const u = await requireRole(ROLES);
  return { id: u.id, fullName: u.fullName, role: u.role, ip: await getClientIp() };
}

export async function listUsersAction(
  raw: unknown,
): Promise<ActionResult<ListResult<users.UserRow>>> {
  return runAction(listQuerySchema, raw, async (q) => {
    await requireRole(ROLES);
    return users.listUsers(await getDataSource(), q);
  });
}

export async function createUserAction(raw: unknown): Promise<ActionResult<users.UserRow>> {
  return runAction(createUserSchema, raw, async (input) => {
    const actor = await adminActor();
    return users.createUser(await getDataSource(), input, actor);
  });
}

export async function updateUserAction(raw: unknown): Promise<ActionResult<users.UserRow>> {
  return runAction(updateUserSchema, raw, async (input) => {
    const actor = await adminActor();
    return users.updateUser(await getDataSource(), input, actor);
  });
}

export async function resetUserPasswordAction(raw: unknown): Promise<ActionResult<users.UserRow>> {
  return runAction(resetPasswordSchema, raw, async (input) => {
    const actor = await adminActor();
    return users.resetUserPassword(await getDataSource(), input, actor);
  });
}

export async function setUserActiveAction(raw: unknown): Promise<ActionResult<users.UserRow>> {
  return runAction(setUserActiveSchema, raw, async (input) => {
    const actor = await adminActor();
    return users.setUserActive(await getDataSource(), input.id, input.isActive, actor);
  });
}
