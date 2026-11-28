import 'server-only';
import type { DataSource, EntityManager } from 'typeorm';
import type { z } from 'zod';
import { checkTaskInsideSite } from '@/lib/site-plan';
import { formatDateValue } from '@/lib/format';
import { t } from '@/lib/strings/en';
import type { PlanTaskData, UpdatePlanTaskData, taskDoneSchema } from '@/lib/validation/site-plan';
import { AppError, ForbiddenError } from '@/server/auth/errors';
import { SitePlanTask } from '@/server/entities';
import { recordAudit } from './audit.service';
import { assertCanWorkOnSite } from './site-work.service';
import type { Actor } from './types';

const E = t.sitePlan.errors;

export interface PlanTaskView {
  id: string;
  siteId: string;
  title: string;
  details: string | null;
  startDate: string;
  endDate: string;
  sortOrder: number;
  done: boolean;
  doneAt: string | null;
  doneByName: string | null;
}

const COLUMNS = `k.id, k."siteId", k.title, k.details, k."startDate"::text AS "startDate", k."endDate"::text AS "endDate",
  k."sortOrder", k."doneAt", k."doneByName"`;

type TaskRow = Omit<PlanTaskView, 'done' | 'doneAt'> & { doneAt: Date | null };
const toView = (r: TaskRow): PlanTaskView => ({
  ...r,
  done: r.doneAt !== null,
  doneAt: r.doneAt?.toISOString() ?? null,
});

/** All tasks of a site, by start date then order. Callers check access first. */
export async function listPlanTasks(
  db: DataSource | EntityManager,
  siteId: string,
): Promise<PlanTaskView[]> {
  const rows = (await db.query(
    `SELECT ${COLUMNS} FROM site_plan_tasks k
      WHERE k."siteId" = $1 AND k."deletedAt" IS NULL
      ORDER BY k."startDate", k."sortOrder", k.title, k."createdAt"`,
    [siteId],
  )) as TaskRow[];
  return rows.map(toView);
}

async function loadView(em: EntityManager, id: string): Promise<PlanTaskView> {
  const rows = (await em.query(`SELECT ${COLUMNS} FROM site_plan_tasks k WHERE k.id = $1`, [
    id,
  ])) as TaskRow[];
  return toView(rows[0]!);
}

/** Only the admin writes the plan itself (a second check behind the action's role check). */
function assertAdmin(actor: Actor): void {
  if (actor.role !== 'ADMIN') throw new ForbiddenError();
}

/** Locks the site and refuses dates outside its start and expected end. */
async function assertInsideSite(
  em: EntityManager,
  siteId: string,
  dates: { startDate: string; endDate: string },
): Promise<void> {
  const rows = (await em.query(
    `SELECT "startDate"::text AS "startDate", "expectedEndDate"::text AS "expectedEndDate"
       FROM sites WHERE id = $1 AND "deletedAt" IS NULL FOR UPDATE`,
    [siteId],
  )) as { startDate: string | null; expectedEndDate: string | null }[];
  const site = rows[0];
  if (!site) throw new AppError(E.siteNotFound);
  const problem = checkTaskInsideSite(dates, site);
  if (problem === 'beforeStart')
    throw new AppError(t.common.fixFields, {
      startDate: [E.beforeStart(formatDateValue(site.startDate!))],
    });
  if (problem === 'afterEnd')
    throw new AppError(t.common.fixFields, {
      endDate: [E.afterEnd(formatDateValue(site.expectedEndDate!))],
    });
}

const snapshot = (
  k: Pick<PlanTaskView, 'title' | 'details' | 'startDate' | 'endDate' | 'sortOrder'>,
) => ({
  title: k.title,
  details: k.details,
  startDate: k.startDate,
  endDate: k.endDate,
  sortOrder: k.sortOrder,
});

export async function createPlanTask(
  ds: DataSource,
  input: PlanTaskData,
  actor: Actor,
): Promise<PlanTaskView> {
  assertAdmin(actor);
  return ds.transaction(async (em) => {
    await assertInsideSite(em, input.siteId, input);
    const row = em.getRepository(SitePlanTask).create({
      siteId: input.siteId,
      title: input.title,
      details: input.details,
      startDate: input.startDate,
      endDate: input.endDate,
      sortOrder: input.sortOrder,
      createdBy: actor.id,
      updatedBy: actor.id,
    });
    await em.getRepository(SitePlanTask).save(row);
    await recordAudit(em, actor, {
      entityType: 'SitePlanTask',
      entityId: row.id,
      action: 'CREATE',
      newValue: { siteId: input.siteId, ...snapshot(input) },
    });
    return loadView(em, row.id);
  });
}

async function lockTask(em: EntityManager, id: string): Promise<SitePlanTask> {
  const task = await em
    .getRepository(SitePlanTask)
    .createQueryBuilder('k')
    .setLock('pessimistic_write')
    .where('k.id = :id AND k.deletedAt IS NULL', { id })
    .getOne();
  if (!task) throw new AppError(E.taskNotFound);
  return task;
}

export async function updatePlanTask(
  ds: DataSource,
  input: UpdatePlanTaskData,
  actor: Actor,
): Promise<PlanTaskView> {
  assertAdmin(actor);
  return ds.transaction(async (em) => {
    const task = await lockTask(em, input.id);
    await assertInsideSite(em, task.siteId, input);
    const before = snapshot(task);
    const after = snapshot(input);
    Object.assign(task, after, { updatedBy: actor.id });
    await em.getRepository(SitePlanTask).save(task);
    if (JSON.stringify(before) !== JSON.stringify(after))
      await recordAudit(em, actor, {
        entityType: 'SitePlanTask',
        entityId: task.id,
        action: 'UPDATE',
        oldValue: before,
        newValue: after,
      });
    return loadView(em, task.id);
  });
}

export async function deletePlanTask(ds: DataSource, id: string, actor: Actor): Promise<void> {
  assertAdmin(actor);
  await ds.transaction(async (em) => {
    const task = await lockTask(em, id);
    await em.getRepository(SitePlanTask).softDelete(id);
    await recordAudit(em, actor, {
      entityType: 'SitePlanTask',
      entityId: id,
      action: 'DELETE',
      oldValue: { siteId: task.siteId, ...snapshot(task) },
    });
  });
}

/**
 * Marks a task done or not done. The admin may on any site; a supervisor only on the site they
 * supervise. Saves when and by whom; doing the same again changes nothing.
 */
export async function setTaskDone(
  ds: DataSource,
  input: z.output<typeof taskDoneSchema>,
  actor: Actor,
): Promise<PlanTaskView> {
  return ds.transaction(async (em) => {
    const task = await lockTask(em, input.id);
    await assertCanWorkOnSite(em, actor, task.siteId);
    const isDone = task.doneAt !== null;
    if (isDone === input.done) return loadView(em, task.id);
    const oldValue = { done: isDone, doneByName: task.doneByName };
    Object.assign(task, {
      doneAt: input.done ? new Date() : null,
      doneBy: input.done ? actor.id : null,
      doneByName: input.done ? actor.fullName : null,
      updatedBy: actor.id,
    });
    await em.getRepository(SitePlanTask).save(task);
    await recordAudit(em, actor, {
      entityType: 'SitePlanTask',
      entityId: task.id,
      action: 'UPDATE',
      oldValue,
      newValue: { done: input.done, doneByName: task.doneByName },
    });
    return loadView(em, task.id);
  });
}
