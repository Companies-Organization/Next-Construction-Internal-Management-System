/** What a client sees of the plan and the daily progress (test database only). */
import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { planTaskSchema } from '@/lib/validation/site-plan';
import { createProgressSchema } from '@/lib/validation/site-progress';
import { openTestDb } from '@/test/db';
import { addFile } from '@/test/portal-fixture';
import {
  addEmployee,
  dropWorkFixture,
  makeWorkFixture,
  markAttendance,
  type WorkFixture,
} from '@/test/work-fixture';
import { clientCanReadFile, getPortalSite } from './portal.service';
import { createPlanTask, setTaskDone } from './site-plan.service';
import { createProgress, defaultLabourCount } from './site-progress.service';

let ds: DataSource;
let f: WorkFixture;
const NOW = new Date('2026-02-11T06:00:00Z'); // 11:30 on 11/02/2026 in Colombo
const WORKER_FIRST = 'Zebediah';
const WORKER_LAST = 'Quillfeather';

const task = (siteId: string, title: string, startDate: string, endDate = startDate) =>
  planTaskSchema.parse({
    siteId,
    title,
    details: 'Secret detail?',
    startDate,
    endDate,
    sortOrder: '',
  });

beforeAll(async () => {
  ds = await openTestDb();
  f = await makeWorkFixture(ds);

  const worker = await addEmployee(ds, f, WORKER_FIRST, WORKER_LAST);
  await markAttendance(ds, worker, f.siteA1, '2026-02-10', 'PRESENT');
  const yesterday = await createPlanTask(
    ds,
    task(f.siteA1, 'Yesterday job', '2026-02-10'),
    f.admin,
  );
  await createPlanTask(ds, task(f.siteA1, 'Today job', '2026-02-09', '2026-02-12'), f.admin);
  await createPlanTask(ds, task(f.siteA1, 'Tomorrow job', '2026-02-12'), f.admin);
  await createPlanTask(ds, task(f.siteA1, 'Next month', '2026-03-10'), f.admin);
  await setTaskDone(ds, { id: yesterday.id, done: true }, f.supervisor1.actor);
  await createPlanTask(ds, task(f.siteB, 'Client B only', '2026-02-11'), f.admin);

  const photo = await addFile(ds, f.supervisor1.id, 'PROGRESS_PHOTO');
  f.fileIds.push(photo);
  await createProgress(
    ds,
    createProgressSchema.parse({
      siteId: f.siteA1,
      workDate: '2026-02-10',
      description: 'Walls up to first floor',
      labourerCount: await defaultLabourCount(ds, f.siteA1, '2026-02-10', f.admin),
      photoFileIds: [photo],
    }),
    f.supervisor1.actor,
  );
  await createProgress(
    ds,
    createProgressSchema.parse({
      siteId: f.siteB,
      workDate: '2026-02-10',
      description: 'Client B progress',
      labourerCount: 5,
      photoFileIds: [],
    }),
    f.admin,
  );
});
afterAll(async () => {
  await dropWorkFixture(ds, f);
  await ds.destroy();
});

describe('portal plan', () => {
  it('shows the yesterday / today / tomorrow panel for the Colombo date, with done state', async () => {
    const site = (await getPortalSite(ds, f.clientA, f.siteA1, NOW))!;
    const { panel } = site.plan;
    expect(panel.dates).toEqual({
      yesterday: '2026-02-10',
      today: '2026-02-11',
      tomorrow: '2026-02-12',
    });
    expect(panel.yesterday.map((x) => [x.title, x.done])).toEqual([
      ['Today job', false],
      ['Yesterday job', true],
    ]);
    expect(panel.today.map((x) => x.title)).toEqual(['Today job']);
    expect(panel.tomorrow.map((x) => x.title)).toEqual(['Today job', 'Tomorrow job']);
  });

  it('groups the plan by week from the site start date and marks the current week', async () => {
    const site = (await getPortalSite(ds, f.clientA, f.siteA1, NOW))!;
    // the site starts on 01/01: 09/02 is in week 6 (a task to 12/02 also reaches week 7), 10/03 in week 10
    expect(site.plan.weeks.map((w) => w.week)).toEqual([6, 7, 10]);
    const current = site.plan.weeks.filter((w) => w.current);
    expect(current).toHaveLength(1);
    expect(current[0]!.tasks.map((x) => x.title)).toContain('Today job');
  });

  it("never carries another client's tasks, and an empty plan is empty", async () => {
    const a = JSON.stringify((await getPortalSite(ds, f.clientA, f.siteA1, NOW))!.plan);
    expect(a).not.toContain('Client B only');
    const none = (await getPortalSite(ds, f.clientA, f.siteA2, NOW))!;
    expect(none.plan.weeks).toEqual([]);
    expect([none.plan.panel.yesterday, none.plan.panel.today, none.plan.panel.tomorrow]).toEqual([
      [],
      [],
      [],
    ]);
    expect(await getPortalSite(ds, f.clientA, f.siteB, NOW)).toBeNull();
  });

  it('a task has only what the client may see: no worker, no staff name', async () => {
    const site = (await getPortalSite(ds, f.clientA, f.siteA1, NOW))!;
    const all = site.plan.weeks.flatMap((w) => w.tasks);
    expect(all.length).toBeGreaterThan(0);
    for (const t of all)
      expect(Object.keys(t).sort()).toEqual(
        ['details', 'done', 'doneAt', 'endDate', 'id', 'startDate', 'title'].sort(),
      );
    expect(JSON.stringify(site.plan)).not.toContain(f.supervisor1.actor.fullName);
  });
});

describe('portal progress', () => {
  it('lists the days of that site only, newest first', async () => {
    const site = (await getPortalSite(ds, f.clientA, f.siteA1, NOW))!;
    expect(site.progress.map((p) => p.description)).toEqual(['Walls up to first floor']);
    expect(site.progress[0]).toMatchObject({ workDate: '2026-02-10', labourerCount: 1 });
    expect(site.progress[0]!.photoFileIds).toHaveLength(1);
    const b = (await getPortalSite(ds, f.clientB, f.siteB, NOW))!;
    expect(b.progress.map((p) => p.description)).toEqual(['Client B progress']);
  });

  it('shape test: only id, date, description, count and photos; no worker or staff names', async () => {
    const site = (await getPortalSite(ds, f.clientA, f.siteA1, NOW))!;
    for (const p of site.progress)
      expect(Object.keys(p).sort()).toEqual(
        ['description', 'id', 'labourerCount', 'photoFileIds', 'workDate'].sort(),
      );
    const json = JSON.stringify(site);
    for (const secret of [
      WORKER_FIRST,
      WORKER_LAST,
      f.supervisor1.actor.fullName,
      f.supervisor1.username,
      'savedBy',
      'employee',
      'attendance',
      'doneBy',
    ])
      expect(json, secret).not.toContain(secret);
  });

  it('has a count that is a number, never a list of workers', async () => {
    const site = (await getPortalSite(ds, f.clientA, f.siteA1, NOW))!;
    expect(typeof site.progress[0]!.labourerCount).toBe('number');
  });
});

describe('progress photos and the client', () => {
  it("are readable by the site's client, not another client, and only once saved", async () => {
    const saved = (await getPortalSite(ds, f.clientA, f.siteA1, NOW))!.progress[0]!
      .photoFileIds[0]!;
    const fresh = await addFile(ds, f.supervisor1.id, 'PROGRESS_PHOTO');
    f.fileIds.push(fresh);
    const can = (clientId: string, userId: string, id: string) =>
      clientCanReadFile(ds, { clientId, userId }, id);
    expect(await can(f.clientA, f.userA.id, saved)).toBe(true);
    expect(await can(f.clientB, f.userB.id, saved)).toBe(false);
    expect(await can(f.clientA, f.userA.id, fresh)).toBe(false);
    expect(await can(f.clientA, f.userA.id, randomUUID())).toBe(false);
  });

  it('a deleted record no longer shows its photos to the client', async () => {
    const photo = await addFile(ds, f.admin.id, 'PROGRESS_PHOTO');
    f.fileIds.push(photo);
    const rec = await createProgress(
      ds,
      createProgressSchema.parse({
        siteId: f.siteA2,
        workDate: '2026-02-01',
        description: 'Short lived',
        labourerCount: 1,
        photoFileIds: [photo],
      }),
      f.admin,
    );
    expect(await clientCanReadFile(ds, { clientId: f.clientA, userId: f.userA.id }, photo)).toBe(
      true,
    );
    await ds.query(`UPDATE site_daily_progress SET "deletedAt" = now() WHERE id = $1`, [rec.id]);
    expect(await clientCanReadFile(ds, { clientId: f.clientA, userId: f.userA.id }, photo)).toBe(
      false,
    );
  });
});
