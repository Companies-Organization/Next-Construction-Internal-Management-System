'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { ActionResult } from '@/lib/action-result';
import {
  assignSchema,
  attendanceSheetSchema,
  monthSchema,
  sheetQuerySchema,
  updateAssignmentSchema,
} from '@/lib/validation/attendance';
import { idSchema } from '@/lib/validation/employee';
import { actorFor } from '@/server/actions/actor';
import { runAction } from '@/server/actions/safe-action';
import { requireRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import * as wf from '@/server/services/workforce.service';

/** Admin-only for now; supervisors get site-limited access when roles are split. */
const ROLES = ['ADMIN'] as const;

export async function assignEmployeesAction(raw: unknown): Promise<ActionResult<number>> {
  return runAction(assignSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    const n = await wf.assignEmployees(await getDataSource(), input, actor);
    revalidatePath(`/sites/${input.siteId}`);
    return n;
  });
}

export async function updateAssignmentAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(updateAssignmentSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    await wf.updateAssignment(await getDataSource(), input, actor);
    return undefined;
  });
}

export async function deleteAssignmentAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(idSchema, raw, async ({ id }) => {
    const actor = await actorFor(ROLES);
    await wf.deleteAssignment(await getDataSource(), id, actor);
    return undefined;
  });
}

export async function getAttendanceSheetAction(raw: unknown): Promise<ActionResult<wf.SheetRow[]>> {
  return runAction(sheetQuerySchema, raw, async ({ siteId, date }) => {
    await requireRole(ROLES);
    return wf.getAttendanceSheet(await getDataSource(), siteId, date);
  });
}

export async function saveAttendanceAction(raw: unknown): Promise<ActionResult<number>> {
  return runAction(attendanceSheetSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    return wf.saveAttendanceSheet(await getDataSource(), input, actor);
  });
}

export async function getSiteMonthAction(
  raw: unknown,
): Promise<ActionResult<Awaited<ReturnType<typeof wf.getSiteMonth>>>> {
  return runAction(
    z.object({ siteId: z.uuid(), month: monthSchema }),
    raw,
    async ({ siteId, month }) => {
      await requireRole(ROLES);
      return wf.getSiteMonth(await getDataSource(), siteId, month);
    },
  );
}

export async function getEmployeeMonthAction(
  raw: unknown,
): Promise<ActionResult<Awaited<ReturnType<typeof wf.getEmployeeMonth>>>> {
  return runAction(
    z.object({ employeeId: z.uuid(), month: monthSchema }),
    raw,
    async ({ employeeId, month }) => {
      await requireRole(ROLES);
      return wf.getEmployeeMonth(await getDataSource(), employeeId, month);
    },
  );
}
