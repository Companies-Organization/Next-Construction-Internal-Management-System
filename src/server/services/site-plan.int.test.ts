/** Plan tasks and who may mark them done (test database only). */
import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { planTaskSchema, updatePlanTaskSchema } from '@/lib/validation/site-plan';
import { deleteSite } from './site.service';
import { openTestDb } from '@/test/db';
import { dropWorkFixture, makeWorkFixture, type WorkFixture } from '@/test/work-fixture';
import {
  createPlanTask,
  deletePlanTask,
  listPlanTasks,
  setTaskDone,
  updatePlanTask,
} from './site-plan.service';
import type { Actor } from './types';

let ds: DataSource;
let f: WorkFixture;
const actor = (u: { actor: Actor }) => u.actor;

const task = (siteId: string, extra: Record<string, unknown> = {}) =>
  planTaskSchema.parse({
    siteId,
    title: 'Dig trenches',
    details: 'Along the east wall',
    startDate: '2026-02-02',
    endDate: '2026-02-04',
    sortOrder: '',
    ...extra,
  });

const auditCount = async (entityId: string, action?: string) =>
  Number(
    (
      (await ds.query(
        `SELECT count(*)::int AS n FROM audit_logs WHERE "entityType" = 'SitePlanTask' AND "entityId" = $1
            AND ($2::text IS NULL OR action = $2)`,
        [entityId, action ?? null],
      )) as [{ n: number }]
    )[0].n,
  );

beforeAll(async () => {
  ds = await openTestDb();
  f = await makeWorkFixture(ds);
});
afterAll(async () => {
  await dropWorkFixture(ds, f);
  await ds.destroy();
});

describe('creating, changing and removing tasks', () => {
  it('saves a task, lists it and writes an audit row', async () => {
    const t = await createPlanTask(ds, task(f.siteA1), f.admin);
    expect(t).toMatchObject({
      siteId: f.siteA1,
      title: 'Dig trenches',
      details: 'Along the east wall',
      startDate: '2026-02-02',
      endDate: '2026-02-04',
      sortOrder: 0,
      done: false,
      doneAt: null,
      doneByName: null,
    });
    expect((await listPlanTasks(ds, f.siteA1)).map((x) => x.id)).toContain(t.id);
    expect(await auditCount(t.id, 'CREATE')).toBe(1);
  });

  it('lists tasks by start date, then sort order', async () => {
    const site = f.siteA2;
    const late = await createPlanTask(
      ds,
      task(site, { title: 'Roof', startDate: '2026-03-01', endDate: '2026-03-01' }),
      f.admin,
    );
    const b = await createPlanTask(ds, task(site, { title: 'B second', sortOrder: 2 }), f.admin);
    const a = await createPlanTask(ds, task(site, { title: 'A first', sortOrder: 1 }), f.admin);
    expect((await listPlanTasks(ds, site)).map((x) => x.id)).toEqual([a.id, b.id, late.id]);
  });

  it('updates a task and audits the change; the site cannot be changed', async () => {
    const t = await createPlanTask(ds, task(f.siteA1, { title: 'Original' }), f.admin);
    const updated = await updatePlanTask(
      ds,
      updatePlanTaskSchema.parse({
        id: t.id,
        title: 'Renamed',
        details: '',
        startDate: '2026-02-03',
        endDate: '2026-02-03',
        sortOrder: '5',
      }),
      f.admin,
    );
    expect(updated).toMatchObject({
      id: t.id,
      siteId: f.siteA1,
      title: 'Renamed',
      details: null,
      startDate: '2026-02-03',
      sortOrder: 5,
    });
    expect(await auditCount(t.id, 'UPDATE')).toBe(1);
  });

  it('removes a task (soft delete, audited) and then it is gone', async () => {
    const t = await createPlanTask(ds, task(f.siteA1, { title: 'Temporary' }), f.admin);
    await deletePlanTask(ds, t.id, f.admin);
    expect((await listPlanTasks(ds, f.siteA1)).map((x) => x.id)).not.toContain(t.id);
    const [{ n }] = (await ds.query(
      `SELECT count(*)::int AS n FROM site_plan_tasks WHERE id = $1 AND "deletedAt" IS NOT NULL`,
      [t.id],
    )) as [{ n: number }];
    expect(n).toBe(1);
    expect(await auditCount(t.id, 'DELETE')).toBe(1);
    await expect(deletePlanTask(ds, t.id, f.admin)).rejects.toThrow();
  });

  it('refuses a task outside the site dates, with the date field named', async () => {
    // The fixture sites start on 2026-01-01 and have no expected end.
    await expect(
      createPlanTask(
        ds,
        task(f.siteA1, { startDate: '2025-12-31', endDate: '2026-01-02' }),
        f.admin,
      ),
    ).rejects.toMatchObject({ fieldErrors: { startDate: expect.any(Array) } });
    await ds.query(`UPDATE sites SET "expectedEndDate" = '2026-06-30' WHERE id = $1`, [f.siteA1]);
    await expect(
      createPlanTask(
        ds,
        task(f.siteA1, { startDate: '2026-06-30', endDate: '2026-07-01' }),
        f.admin,
      ),
    ).rejects.toMatchObject({ fieldErrors: { endDate: expect.any(Array) } });
    const ok = await createPlanTask(
      ds,
      task(f.siteA1, { startDate: '2026-01-01', endDate: '2026-06-30' }),
      f.admin,
    );
    expect(ok.id).toBeTruthy();
    // moving an existing task outside is refused too
    await expect(
      updatePlanTask(
        ds,
        updatePlanTaskSchema.parse({
          id: ok.id,
          title: 'Moved',
          details: '',
          startDate: '2026-06-30',
          endDate: '2026-07-02',
          sortOrder: '',
        }),
        f.admin,
      ),
    ).rejects.toMatchObject({ fieldErrors: { endDate: expect.any(Array) } });
    await ds.query(`UPDATE sites SET "expectedEndDate" = NULL WHERE id = $1`, [f.siteA1]);
  });

  it('a site with plan tasks cannot be deleted', async () => {
    await createPlanTask(ds, task(f.siteB, { title: 'Keeps the site' }), f.admin);
    await expect(deleteSite(ds, f.siteB, f.admin)).rejects.toThrow(/work plan/);
  });

  it('refuses a site that does not exist and a task that does not exist', async () => {
    await expect(createPlanTask(ds, task(randomUUID()), f.admin)).rejects.toThrow();
    await expect(
      updatePlanTask(
        ds,
        updatePlanTaskSchema.parse({
          id: randomUUID(),
          title: 'Nothing',
          details: '',
          startDate: '2026-02-02',
          endDate: '2026-02-02',
          sortOrder: '',
        }),
        f.admin,
      ),
    ).rejects.toThrow();
  });

  it('only the admin changes the plan itself: not a supervisor, manager or client', async () => {
    for (const who of [f.supervisor1.actor, f.manager.actor, f.userA.actor]) {
      await expect(createPlanTask(ds, task(f.siteA1), who), who.role).rejects.toThrow();
    }
    const t = await createPlanTask(ds, task(f.siteA1, { title: 'Guarded' }), f.admin);
    await expect(deletePlanTask(ds, t.id, f.supervisor1.actor)).rejects.toThrow();
    expect((await listPlanTasks(ds, f.siteA1)).map((x) => x.id)).toContain(t.id);
  });
});

describe('marking a task done', () => {
  it('stores when and by whom, and undo clears both', async () => {
    const t = await createPlanTask(ds, task(f.siteA1, { title: 'Done me' }), f.admin);
    const before = Date.now();
    const done = await setTaskDone(ds, { id: t.id, done: true }, actor(f.supervisor1));
    expect(done.done).toBe(true);
    expect(done.doneByName).toBe(f.supervisor1.actor.fullName);
    expect(Date.parse(done.doneAt!)).toBeGreaterThanOrEqual(before - 1000);
    const [row] = (await ds.query(`SELECT "doneBy" FROM site_plan_tasks WHERE id = $1`, [
      t.id,
    ])) as {
      doneBy: string;
    }[];
    expect(row!.doneBy).toBe(f.supervisor1.id);
    expect(await auditCount(t.id, 'UPDATE')).toBe(1);

    const undone = await setTaskDone(ds, { id: t.id, done: false }, actor(f.supervisor1));
    expect(undone).toMatchObject({ done: false, doneAt: null, doneByName: null });
    expect(await auditCount(t.id, 'UPDATE')).toBe(2);
  });

  it('the admin may mark any site, and marking twice changes nothing more', async () => {
    const t = await createPlanTask(ds, task(f.siteA2, { title: 'Admin marks' }), f.admin);
    const first = await setTaskDone(ds, { id: t.id, done: true }, f.admin);
    const again = await setTaskDone(ds, { id: t.id, done: true }, f.supervisor2.actor);
    expect(first.done && again.done).toBe(true);
    expect(again.doneAt).toBe(first.doneAt);
    expect(again.doneByName).toBe(f.admin.fullName);
    expect(await auditCount(t.id, 'UPDATE')).toBe(1);
  });

  it("another site's supervisor, an unlinked supervisor, a manager and a client may not", async () => {
    const t = await createPlanTask(ds, task(f.siteA1, { title: 'Not yours' }), f.admin);
    for (const who of [f.supervisor2.actor, f.unlinked.actor, f.manager.actor, f.userA.actor]) {
      await expect(setTaskDone(ds, { id: t.id, done: true }, who), who.fullName).rejects.toThrow();
    }
    const [row] = await listPlanTasks(ds, f.siteA1).then((l) => l.filter((x) => x.id === t.id));
    expect(row!.done).toBe(false);
  });

  it('a supervisor who was moved off the site, or a disabled account, may not', async () => {
    const t = await createPlanTask(ds, task(f.siteA1, { title: 'Moved off' }), f.admin);
    await ds.query(`UPDATE sites SET "supervisorId" = $2 WHERE id = $1`, [
      f.siteA1,
      f.supervisorEmployee2,
    ]);
    await expect(setTaskDone(ds, { id: t.id, done: true }, f.supervisor1.actor)).rejects.toThrow();
    await ds.query(`UPDATE sites SET "supervisorId" = $2 WHERE id = $1`, [
      f.siteA1,
      f.supervisorEmployee1,
    ]);
    await ds.query(`UPDATE users SET "isActive" = false WHERE id = $1`, [f.supervisor1.id]);
    await expect(setTaskDone(ds, { id: t.id, done: true }, f.supervisor1.actor)).rejects.toThrow();
    await ds.query(`UPDATE users SET "isActive" = true WHERE id = $1`, [f.supervisor1.id]);
    expect((await setTaskDone(ds, { id: t.id, done: true }, f.supervisor1.actor)).done).toBe(true);
  });

  it('a task that does not exist, or was deleted, is refused', async () => {
    await expect(setTaskDone(ds, { id: randomUUID(), done: true }, f.admin)).rejects.toThrow();
    const t = await createPlanTask(ds, task(f.siteA1, { title: 'Gone' }), f.admin);
    await deletePlanTask(ds, t.id, f.admin);
    await expect(setTaskDone(ds, { id: t.id, done: true }, f.supervisor1.actor)).rejects.toThrow();
  });
});
