import 'server-only';
import type { DataSource, EntityManager } from 'typeorm';
import { colomboToday } from '@/lib/site-plan';
import { t } from '@/lib/strings/en';
import type { CreateProgressData, UpdateProgressData } from '@/lib/validation/site-progress';
import { AppError, ForbiddenError } from '@/server/auth/errors';
import { SiteDailyProgress } from '@/server/entities';
import { recordAudit } from './audit.service';
import { isUniqueViolation } from './db-errors';
import { assertCanWorkOnSite } from './site-work.service';
import type { Actor } from './types';

const E = t.siteProgress.errors;

export interface ProgressView {
  id: string;
  siteId: string;
  workDate: string;
  description: string;
  labourerCount: number;
  photoFileIds: string[];
  savedByName: string;
  savedAt: string;
}

const COLUMNS = `d.id, d."siteId", d."workDate"::text AS "workDate", d.description, d."labourerCount",
  d."photoFileIds", d."savedByName", d."updatedAt"`;

type ProgressRow = Omit<ProgressView, 'savedAt'> & { updatedAt: Date };
const toView = ({ updatedAt, ...r }: ProgressRow): ProgressView => ({
  ...r,
  savedAt: updatedAt.toISOString(),
});

/** Newest day first. Callers check access first. */
export async function listProgress(
  db: DataSource | EntityManager,
  siteId: string,
): Promise<ProgressView[]> {
  const rows = (await db.query(
    `SELECT ${COLUMNS} FROM site_daily_progress d
      WHERE d."siteId" = $1 AND d."deletedAt" IS NULL ORDER BY d."workDate" DESC`,
    [siteId],
  )) as ProgressRow[];
  return rows.map(toView);
}

async function loadView(em: EntityManager, id: string): Promise<ProgressView> {
  const rows = (await em.query(`SELECT ${COLUMNS} FROM site_daily_progress d WHERE d.id = $1`, [
    id,
  ])) as ProgressRow[];
  return toView(rows[0]!);
}

/**
 * The labourers marked present or on a half day at this site on that day. It is only a starting
 * point for the form: the person adding the progress may change it.
 */
export async function defaultLabourCount(
  ds: DataSource,
  siteId: string,
  workDate: string,
  actor: Actor,
): Promise<number> {
  await assertCanWorkOnSite(ds, actor, siteId);
  const [{ n }] = (await ds.query(
    `SELECT count(*)::int AS n FROM attendance
      WHERE "siteId" = $1 AND date = $2 AND status IN ('PRESENT', 'HALF_DAY') AND "deletedAt" IS NULL`,
    [siteId, workDate],
  )) as [{ n: number }];
  return n;
}

/**
 * Every photo must be a progress photo. A supervisor may attach only photos they uploaded
 * themselves or that are already on this record; the admin may attach any progress photo.
 */
async function assertPhotos(
  em: EntityManager,
  ids: string[],
  actor: Actor,
  already: string[] = [],
): Promise<void> {
  if (ids.length === 0) return;
  const rows = (await em.query(
    `SELECT id, "createdBy" FROM stored_files WHERE id = ANY($1::uuid[]) AND purpose = 'PROGRESS_PHOTO'`,
    [ids],
  )) as { id: string; createdBy: string | null }[];
  const usable = new Set(
    rows
      .filter((r) => actor.role === 'ADMIN' || r.createdBy === actor.id || already.includes(r.id))
      .map((r) => r.id),
  );
  if (ids.some((id) => !usable.has(id)))
    throw new AppError(t.common.fixFields, { photoFileIds: [E.photos] });
}

const dayTaken = () => new AppError(t.common.fixFields, { workDate: [E.dayTaken] });

export async function createProgress(
  ds: DataSource,
  input: CreateProgressData,
  actor: Actor,
): Promise<ProgressView> {
  if (input.workDate > colomboToday())
    throw new AppError(t.common.fixFields, { workDate: [E.futureDate] });
  try {
    return await ds.transaction(async (em) => {
      await assertCanWorkOnSite(em, actor, input.siteId);
      await assertPhotos(em, input.photoFileIds, actor);
      const repo = em.getRepository(SiteDailyProgress);
      const row = repo.create({
        siteId: input.siteId,
        workDate: input.workDate,
        description: input.description,
        labourerCount: input.labourerCount,
        photoFileIds: input.photoFileIds,
        savedByName: actor.fullName,
        createdBy: actor.id,
        updatedBy: actor.id,
      });
      await repo.save(row);
      await recordAudit(em, actor, {
        entityType: 'SiteDailyProgress',
        entityId: row.id,
        action: 'CREATE',
        newValue: {
          siteId: input.siteId,
          workDate: input.workDate,
          description: input.description,
          labourerCount: input.labourerCount,
          photos: input.photoFileIds.length,
        },
      });
      return loadView(em, row.id);
    });
  } catch (err) {
    if (isUniqueViolation(err, 'UQ_site_daily_progress_day')) throw dayTaken();
    throw err;
  }
}

async function lockProgress(em: EntityManager, id: string): Promise<SiteDailyProgress> {
  const row = await em
    .getRepository(SiteDailyProgress)
    .createQueryBuilder('d')
    .setLock('pessimistic_write')
    .where('d.id = :id AND d.deletedAt IS NULL', { id })
    .getOne();
  if (!row) throw new AppError(E.notFound);
  return row;
}

const content = (r: Pick<SiteDailyProgress, 'description' | 'labourerCount' | 'photoFileIds'>) => ({
  description: r.description,
  labourerCount: r.labourerCount,
  photos: r.photoFileIds.length,
});

/** Changes the text, the count and the photos. The date and the site stay as they were. */
export async function updateProgress(
  ds: DataSource,
  input: UpdateProgressData,
  actor: Actor,
): Promise<ProgressView> {
  return ds.transaction(async (em) => {
    const row = await lockProgress(em, input.id);
    await assertCanWorkOnSite(em, actor, row.siteId);
    await assertPhotos(em, input.photoFileIds, actor, row.photoFileIds);
    const before = content(row);
    Object.assign(row, {
      description: input.description,
      labourerCount: input.labourerCount,
      photoFileIds: input.photoFileIds,
      savedByName: actor.fullName,
      updatedBy: actor.id,
    });
    await em.getRepository(SiteDailyProgress).save(row);
    await recordAudit(em, actor, {
      entityType: 'SiteDailyProgress',
      entityId: row.id,
      action: 'UPDATE',
      oldValue: before,
      newValue: content(row),
    });
    return loadView(em, row.id);
  });
}

/** Only the admin removes a day (a second check behind the action's role check). */
export async function deleteProgress(ds: DataSource, id: string, actor: Actor): Promise<void> {
  if (actor.role !== 'ADMIN') throw new ForbiddenError();
  await ds.transaction(async (em) => {
    const row = await lockProgress(em, id);
    await em.getRepository(SiteDailyProgress).softDelete(id);
    await recordAudit(em, actor, {
      entityType: 'SiteDailyProgress',
      entityId: id,
      action: 'DELETE',
      oldValue: { siteId: row.siteId, workDate: row.workDate, ...content(row) },
    });
  });
}
