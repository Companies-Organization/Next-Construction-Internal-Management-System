/** Daily progress: the count from attendance, one record a day, who may write (test database only). */
import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createProgressSchema, updateProgressSchema } from '@/lib/validation/site-progress';
import { openTestDb } from '@/test/db';
import { addFile } from '@/test/portal-fixture';
import {
  addEmployee,
  dropWorkFixture,
  makeWorkFixture,
  markAttendance,
  type WorkFixture,
} from '@/test/work-fixture';
import {
  createProgress,
  defaultLabourCount,
  deleteProgress,
  listProgress,
  updateProgress,
} from './site-progress.service';

let ds: DataSource;
let f: WorkFixture;
const days = new Map<string, number>();
/** A fresh past day per test so records never clash. */
const nextDay = (siteId: string) => {
  const n = (days.get(siteId) ?? 0) + 1;
  days.set(siteId, n);
  return `2026-03-${String(n).padStart(2, '0')}`;
};

const input = (siteId: string, extra: Record<string, unknown> = {}) =>
  createProgressSchema.parse({
    siteId,
    workDate: nextDay(siteId),
    description: 'Poured the slab',
    labourerCount: '8',
    photoFileIds: [],
    ...extra,
  });

const photo = async (createdBy: string | null) => {
  const id = await addFile(ds, createdBy, 'PROGRESS_PHOTO');
  f.fileIds.push(id);
  return id;
};

beforeAll(async () => {
  ds = await openTestDb();
  f = await makeWorkFixture(ds);
});
afterAll(async () => {
  await dropWorkFixture(ds, f);
  await ds.destroy();
});

describe('labourer count from attendance', () => {
  it('counts PRESENT and HALF_DAY at this site on that day, and nothing else', async () => {
    const day = '2026-04-10';
    const present = await addEmployee(ds, f, 'Pres');
    const present2 = await addEmployee(ds, f, 'Pres2');
    const half = await addEmployee(ds, f, 'Half');
    const absent = await addEmployee(ds, f, 'Abs');
    const leave = await addEmployee(ds, f, 'Lea');
    const elsewhere = await addEmployee(ds, f, 'Else');
    const deleted = await addEmployee(ds, f, 'Del');
    const otherDay = await addEmployee(ds, f, 'Other');
    await markAttendance(ds, present, f.siteA1, day, 'PRESENT');
    await markAttendance(ds, present2, f.siteA1, day, 'PRESENT');
    await markAttendance(ds, half, f.siteA1, day, 'HALF_DAY');
    await markAttendance(ds, absent, f.siteA1, day, 'ABSENT');
    await markAttendance(ds, leave, f.siteA1, day, 'LEAVE');
    await markAttendance(ds, elsewhere, f.siteA2, day, 'PRESENT');
    await markAttendance(ds, deleted, f.siteA1, day, 'PRESENT', { deleted: true });
    await markAttendance(ds, otherDay, f.siteA1, '2026-04-11', 'PRESENT');

    expect(await defaultLabourCount(ds, f.siteA1, day, f.admin)).toBe(3);
    expect(await defaultLabourCount(ds, f.siteA2, day, f.admin)).toBe(1);
    expect(await defaultLabourCount(ds, f.siteA1, '2026-04-12', f.admin)).toBe(0);
  });

  it('a supervisor gets the count only for their own site', async () => {
    expect(await defaultLabourCount(ds, f.siteA1, '2026-04-10', f.supervisor1.actor)).toBe(3);
    await expect(
      defaultLabourCount(ds, f.siteA2, '2026-04-10', f.supervisor1.actor),
    ).rejects.toThrow();
    await expect(
      defaultLabourCount(ds, f.siteA1, '2026-04-10', f.unlinked.actor),
    ).rejects.toThrow();
  });
});

describe('one record per site per day', () => {
  it('saves a record with its photos, count and who wrote it', async () => {
    const p1 = await photo(f.admin.id);
    const p2 = await photo(f.admin.id);
    const saved = await createProgress(
      ds,
      input(f.siteA1, { workDate: '2026-05-05', labourerCount: '14', photoFileIds: [p1, p2] }),
      f.admin,
    );
    expect(saved).toMatchObject({
      siteId: f.siteA1,
      workDate: '2026-05-05',
      description: 'Poured the slab',
      labourerCount: 14,
      photoFileIds: [p1, p2],
    });
    const list = await listProgress(ds, f.siteA1);
    expect(list.find((x) => x.id === saved.id)?.savedByName).toBe(f.admin.fullName);
  });

  it('lists the newest day first', async () => {
    const site = f.siteB;
    const a = await createProgress(ds, input(site, { workDate: '2026-05-01' }), f.admin);
    const b = await createProgress(ds, input(site, { workDate: '2026-05-03' }), f.admin);
    const c = await createProgress(ds, input(site, { workDate: '2026-05-02' }), f.admin);
    expect((await listProgress(ds, site)).map((x) => x.id)).toEqual([b.id, c.id, a.id]);
  });

  it('refuses a second record for the same day, naming the date', async () => {
    const day = '2026-05-06';
    await createProgress(ds, input(f.siteA1, { workDate: day }), f.admin);
    await expect(
      createProgress(ds, input(f.siteA1, { workDate: day }), f.supervisor1.actor),
    ).rejects.toMatchObject({ fieldErrors: { workDate: expect.any(Array) } });
    // another site, same day, is fine
    await createProgress(ds, input(f.siteA2, { workDate: day }), f.admin);
  });

  it('two saves at the same moment make one row', async () => {
    const day = '2026-05-07';
    const results = await Promise.allSettled([
      createProgress(ds, input(f.siteA1, { workDate: day }), f.admin),
      createProgress(ds, input(f.siteA1, { workDate: day }), f.supervisor1.actor),
      createProgress(ds, input(f.siteA1, { workDate: day }), f.admin),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.filter((r) => r.status === 'rejected');
    for (const r of rejected)
      expect((r as PromiseRejectedResult).reason).toMatchObject({
        fieldErrors: { workDate: expect.any(Array) },
      });
    const [{ n }] = (await ds.query(
      `SELECT count(*)::int AS n FROM site_daily_progress WHERE "siteId" = $1 AND "workDate" = $2`,
      [f.siteA1, day],
    )) as [{ n: number }];
    expect(n).toBe(1);
  });

  it('a deleted day can be written again', async () => {
    const day = '2026-05-08';
    const first = await createProgress(ds, input(f.siteA1, { workDate: day }), f.admin);
    await deleteProgress(ds, first.id, f.admin);
    const again = await createProgress(ds, input(f.siteA1, { workDate: day }), f.admin);
    expect(again.id).not.toBe(first.id);
  });
});

describe('dates', () => {
  it('refuses a day in the future, even if the form let it through', async () => {
    const tomorrow = new Date(Date.now() + 2 * 86400000).toLocaleDateString('en-CA', {
      timeZone: 'Asia/Colombo',
    });
    const raw = { ...input(f.siteA1), workDate: tomorrow };
    await expect(createProgress(ds, raw, f.admin)).rejects.toMatchObject({
      fieldErrors: { workDate: expect.any(Array) },
    });
  });
});

describe('who may write', () => {
  it('a supervisor writes only on the site they supervise', async () => {
    const own = await createProgress(ds, input(f.siteA1), f.supervisor1.actor);
    expect(own.siteId).toBe(f.siteA1);
    await expect(createProgress(ds, input(f.siteA2), f.supervisor1.actor)).rejects.toThrow();
    await expect(createProgress(ds, input(f.siteB), f.supervisor1.actor)).rejects.toThrow();
  });

  it('an unlinked supervisor, a manager and a client write nowhere', async () => {
    for (const who of [f.unlinked.actor, f.manager.actor, f.userA.actor])
      await expect(createProgress(ds, input(f.siteA1), who), who.role).rejects.toThrow();
  });

  it('the admin writes on every site', async () => {
    for (const site of [f.siteA1, f.siteA2, f.siteB])
      expect((await createProgress(ds, input(site), f.admin)).siteId).toBe(site);
  });

  it('a supervisor edits their own site only, and the date and site stay', async () => {
    const rec = await createProgress(ds, input(f.siteA1), f.supervisor1.actor);
    const updated = await updateProgress(
      ds,
      updateProgressSchema.parse({
        id: rec.id,
        description: 'Changed my mind',
        labourerCount: 20,
        photoFileIds: [],
      }),
      f.supervisor1.actor,
    );
    expect(updated).toMatchObject({
      id: rec.id,
      siteId: f.siteA1,
      workDate: rec.workDate,
      description: 'Changed my mind',
      labourerCount: 20,
    });
    await expect(
      updateProgress(
        ds,
        updateProgressSchema.parse({
          id: rec.id,
          description: 'Not mine',
          labourerCount: 1,
          photoFileIds: [],
        }),
        f.supervisor2.actor,
      ),
    ).rejects.toThrow();
    const [{ description }] = (await ds.query(
      `SELECT description FROM site_daily_progress WHERE id = $1`,
      [rec.id],
    )) as [{ description: string }];
    expect(description).toBe('Changed my mind');
  });

  it('only the admin deletes a record', async () => {
    const rec = await createProgress(ds, input(f.siteA1), f.supervisor1.actor);
    await expect(deleteProgress(ds, rec.id, f.supervisor1.actor)).rejects.toThrow();
    await expect(deleteProgress(ds, rec.id, f.manager.actor)).rejects.toThrow();
    await deleteProgress(ds, rec.id, f.admin);
    expect((await listProgress(ds, f.siteA1)).map((x) => x.id)).not.toContain(rec.id);
  });

  it('writes an audit row for create, update and delete', async () => {
    const rec = await createProgress(ds, input(f.siteA1), f.admin);
    await updateProgress(
      ds,
      updateProgressSchema.parse({
        id: rec.id,
        description: 'Edited',
        labourerCount: 1,
        photoFileIds: [],
      }),
      f.admin,
    );
    await deleteProgress(ds, rec.id, f.admin);
    const rows = (await ds.query(
      `SELECT action FROM audit_logs WHERE "entityType" = 'SiteDailyProgress' AND "entityId" = $1 ORDER BY "createdAt"`,
      [rec.id],
    )) as { action: string }[];
    expect(rows.map((r) => r.action)).toEqual(['CREATE', 'UPDATE', 'DELETE']);
  });
});

describe('photos', () => {
  it('must be progress photos that exist', async () => {
    const slip = await addFile(ds, f.admin.id, 'PAYMENT_SLIP');
    f.fileIds.push(slip);
    await expect(
      createProgress(ds, input(f.siteA1, { photoFileIds: [slip] }), f.admin),
    ).rejects.toMatchObject({ fieldErrors: { photoFileIds: expect.any(Array) } });
    await expect(
      createProgress(ds, input(f.siteA1, { photoFileIds: [randomUUID()] }), f.admin),
    ).rejects.toMatchObject({ fieldErrors: { photoFileIds: expect.any(Array) } });
  });

  it('a supervisor can attach only photos they uploaded (or already on the record)', async () => {
    const mine = await photo(f.supervisor1.id);
    const adminsPhoto = await photo(f.admin.id);
    const rec = await createProgress(
      ds,
      input(f.siteA1, { photoFileIds: [mine] }),
      f.supervisor1.actor,
    );
    await expect(
      createProgress(ds, input(f.siteA1, { photoFileIds: [adminsPhoto] }), f.supervisor1.actor),
    ).rejects.toMatchObject({ fieldErrors: { photoFileIds: expect.any(Array) } });
    // the admin can attach any progress photo, and the supervisor can then keep it
    const withAdmin = await updateProgress(
      ds,
      updateProgressSchema.parse({
        id: rec.id,
        description: 'With admin photo',
        labourerCount: 1,
        photoFileIds: [mine, adminsPhoto],
      }),
      f.admin,
    );
    expect(withAdmin.photoFileIds).toEqual([mine, adminsPhoto]);
    const kept = await updateProgress(
      ds,
      updateProgressSchema.parse({
        id: rec.id,
        description: 'Supervisor edits',
        labourerCount: 2,
        photoFileIds: [mine, adminsPhoto],
      }),
      f.supervisor1.actor,
    );
    expect(kept.photoFileIds).toEqual([mine, adminsPhoto]);
  });
});
