import 'server-only';
import { colomboToday } from '@/lib/site-plan';
import type { SiteStatus } from '@/lib/sites';
import { t } from '@/lib/strings/en';
import { AppError, ForbiddenError } from '@/server/auth/errors';
import type { Actor } from './types';

/**
 * Who may work on a site's plan and daily progress: the admin on any site, and a site supervisor
 * only where `sites.supervisorId` is the employee linked to their account (`users.employeeId`).
 * The link is read from the database on every call, so unlinking or disabling counts at once.
 */

/** A DataSource or a transaction's EntityManager. */
interface Db {
  query(sql: string, params?: unknown[]): Promise<unknown>;
}

/** An enabled Site Supervisor account whose linked employee is still active (not left, not deleted). */
const ACTIVE_SUPERVISOR = `u.role = 'SITE_SUPERVISOR' AND u."isActive" AND u."deletedAt" IS NULL
  AND u."employeeId" IS NOT NULL
  AND EXISTS (SELECT 1 FROM employees emp
               WHERE emp.id = u."employeeId" AND emp.status = 'ACTIVE' AND emp."deletedAt" IS NULL)`;

/** The employee behind an active, linked Site Supervisor account; otherwise null. */
export async function supervisorEmployeeId(db: Db, userId: string): Promise<string | null> {
  const rows = (await db.query(
    `SELECT u."employeeId" FROM users u WHERE u.id = $1 AND ${ACTIVE_SUPERVISOR}`,
    [userId],
  )) as { employeeId: string }[];
  return rows[0]?.employeeId ?? null;
}

/** May this person upload progress photos? Only a linked supervisor (the admin always may). */
export async function canUploadProgressPhoto(db: Db, userId: string): Promise<boolean> {
  return (await supervisorEmployeeId(db, userId)) !== null;
}

/**
 * Throws unless the actor may work on this site's plan and progress. A site that does not exist
 * or is not the supervisor's own is "not found"; a role that never works on sites is refused.
 */
export async function assertCanWorkOnSite(db: Db, actor: Actor, siteId: string): Promise<void> {
  if (actor.role !== 'ADMIN' && actor.role !== 'SITE_SUPERVISOR') throw new ForbiddenError();
  const rows = (await db.query(
    actor.role === 'ADMIN'
      ? `SELECT 1 FROM sites WHERE id = $1 AND "deletedAt" IS NULL`
      : `SELECT 1 FROM sites s JOIN users u ON u."employeeId" = s."supervisorId"
          WHERE s.id = $1 AND s."deletedAt" IS NULL AND u.id = $2 AND ${ACTIVE_SUPERVISOR}`,
    actor.role === 'ADMIN' ? [siteId] : [siteId, actor.id],
  )) as unknown[];
  if (!rows.length) throw new AppError(t.sitePlan.errors.siteNotFound);
}

export interface MySite {
  id: string;
  siteNo: string;
  name: string;
  status: SiteStatus;
  clientName: string;
  addressLine: string;
  city: string;
  district: string;
  startDate: string | null;
  expectedEndDate: string | null;
  tasksToday: number;
  progressToday: boolean;
}

async function mySites(
  ds: Db,
  userId: string,
  siteId: string | null,
  now: Date,
): Promise<MySite[]> {
  return (await ds.query(
    `SELECT s.id, s."siteNo", s.name, s.status, s."addressLine", s.city, s.district,
            s."startDate"::text AS "startDate", s."expectedEndDate"::text AS "expectedEndDate",
            COALESCE(c."companyName", c."firstName" || ' ' || c."lastName") AS "clientName",
            (SELECT count(*) FROM site_plan_tasks k
              WHERE k."siteId" = s.id AND k."deletedAt" IS NULL
                AND k."startDate" <= $2 AND k."endDate" >= $2)::int AS "tasksToday",
            EXISTS (SELECT 1 FROM site_daily_progress d
                     WHERE d."siteId" = s.id AND d."workDate" = $2 AND d."deletedAt" IS NULL) AS "progressToday"
       FROM sites s
       JOIN users u ON u."employeeId" = s."supervisorId"
       JOIN clients c ON c.id = s."clientId"
      WHERE u.id = $1 AND ${ACTIVE_SUPERVISOR}
        AND s."deletedAt" IS NULL AND ($3::uuid IS NULL OR s.id = $3)
      ORDER BY s."siteNo" DESC`,
    [userId, colomboToday(now), siteId],
  )) as MySite[];
}

/** The sites where this user's linked employee is the supervisor. Empty for anyone else. */
export const listMySites = (db: Db, userId: string, now: Date = new Date()): Promise<MySite[]> =>
  mySites(db, userId, null, now);

/** One of those sites, or null when it is not theirs (the page then shows "not found"). */
export async function getMySite(
  db: Db,
  userId: string,
  siteId: string,
  now: Date = new Date(),
): Promise<MySite | null> {
  return (await mySites(db, userId, siteId, now))[0] ?? null;
}

/**
 * May this supervisor read the file? Only progress photos: those on a record of a site they
 * supervise, or ones they uploaded themselves and have not saved yet.
 */
export async function supervisorCanReadFile(
  db: Db,
  userId: string,
  fileId: string,
): Promise<boolean> {
  if (!(await supervisorEmployeeId(db, userId))) return false;
  const rows = (await db.query(
    `SELECT 1 WHERE
        (EXISTS (SELECT 1 FROM stored_files f
                  WHERE f.id = $2 AND f.purpose = 'PROGRESS_PHOTO' AND f."createdBy" = $1)
         AND NOT EXISTS (SELECT 1 FROM site_daily_progress x
                          WHERE x."deletedAt" IS NULL AND $2::uuid = ANY (x."photoFileIds")))
     OR EXISTS (SELECT 1 FROM site_daily_progress d
                  JOIN sites s ON s.id = d."siteId" AND s."deletedAt" IS NULL
                  JOIN users u ON u."employeeId" = s."supervisorId"
                 WHERE u.id = $1 AND ${ACTIVE_SUPERVISOR} AND d."deletedAt" IS NULL
                   AND $2::uuid = ANY (d."photoFileIds"))`,
    [userId, fileId],
  )) as unknown[];
  return rows.length > 0;
}
