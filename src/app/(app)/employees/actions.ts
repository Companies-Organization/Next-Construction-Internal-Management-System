'use server';
import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/action-result';
import { employeeSchema, idSchema, updateEmployeeSchema } from '@/lib/validation/employee';
import { listQuerySchema, type ListResult } from '@/lib/validation/list-query';
import { actorFor } from '@/server/actions/actor';
import { runAction } from '@/server/actions/safe-action';
import { requireRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import * as employees from '@/server/services/employee.service';

/** Employees are Admin-only for now; other roles get their own access later. */
const ROLES = ['ADMIN'] as const;

export async function listEmployeesAction(
  raw: unknown,
): Promise<ActionResult<ListResult<employees.EmployeeRow>>> {
  return runAction(listQuerySchema, raw, async (q) => {
    await requireRole(ROLES);
    return employees.listEmployees(await getDataSource(), q);
  });
}

export async function createEmployeeAction(
  raw: unknown,
): Promise<ActionResult<{ id: string; employeeNo: string }>> {
  return runAction(employeeSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    const created = await employees.createEmployee(await getDataSource(), input, actor);
    revalidatePath('/employees');
    return created;
  });
}

export async function updateEmployeeAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(updateEmployeeSchema, raw, async ({ id, ...input }) => {
    const actor = await actorFor(ROLES);
    await employees.updateEmployee(await getDataSource(), id, input, actor);
    revalidatePath(`/employees/${id}`);
    return undefined;
  });
}

export async function deleteEmployeeAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(idSchema, raw, async ({ id }) => {
    const actor = await actorFor(ROLES);
    await employees.deleteEmployee(await getDataSource(), id, actor);
    revalidatePath('/employees');
    return undefined;
  });
}
