/** My sites for a supervisor, and which files a supervisor may read or upload (test database only). */
import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createProgressSchema } from '@/lib/validation/site-progress';
import { planTaskSchema } from '@/lib/validation/site-plan';
import { openTestDb } from '@/test/db';
import { addFile } from '@/test/portal-fixture';
import { dropWorkFixture, makeWorkFixture, type WorkFixture } from '@/test/work-fixture';
import { createPlanTask } from './site-plan.service';
import { createProgress } from './site-progress.service';
import {
  assertCanWorkOnSite,
  canUploadProgressPhoto,
  getMySite,
  listMySites,
  supervisorCanReadFile,
} from './site-work.service';

let ds: DataSource;
let f: WorkFixture;

beforeAll(async () => {
  ds = await openTestDb();
  f = await makeWorkFixture(ds);
});
afterAll(async () => {
  await dropWorkFixture(ds, f);
  await ds.destroy();
});

describe('My sites', () => {
  it('lists only the sites where the supervisor is the linked employee', async () => {
    expect((await listMySites(ds, f.supervisor1.id)).map((s) => s.id)).toEqual([f.siteA1]);
    expect((await listMySites(ds, f.supervisor2.id)).map((s) => s.id)).toEqual([f.siteA2]);
  });

  it('is empty for an unlinked supervisor, a manager, a client and an unknown user', async () => {
    for (const id of [f.unlinked.id, f.manager.id, f.userA.id, randomUUID()])
      expect(await listMySites(ds, id), id).toEqual([]);
  });

  it('is empty once the account is disabled or the site has another supervisor', async () => {
    await ds.query(`UPDATE users SET "isActive" = false WHERE id = $1`, [f.supervisor1.id]);
    expect(await listMySites(ds, f.supervisor1.id)).toEqual([]);
    await ds.query(`UPDATE users SET "isActive" = true WHERE id = $1`, [f.supervisor1.id]);
    await ds.query(`UPDATE sites SET "supervisorId" = NULL WHERE id = $1`, [f.siteA1]);
    expect(await listMySites(ds, f.supervisor1.id)).toEqual([]);
    await ds.query(`UPDATE sites SET "supervisorId" = $2 WHERE id = $1`, [
      f.siteA1,
      f.supervisorEmployee1,
    ]);
  });

  it('is empty once the linked employee has left', async () => {
    await ds.query(
      `UPDATE employees SET status = 'LEFT', "leftDate" = '2026-01-02' WHERE id = $1`,
      [f.supervisorEmployee1],
    );
    expect(await listMySites(ds, f.supervisor1.id)).toEqual([]);
    await expect(assertCanWorkOnSite(ds, f.supervisor1.actor, f.siteA1)).rejects.toThrow();
    expect(await canUploadProgressPhoto(ds, f.supervisor1.id)).toBe(false);
    await ds.query(`UPDATE employees SET status = 'ACTIVE', "leftDate" = NULL WHERE id = $1`, [
      f.supervisorEmployee1,
    ]);
    expect((await listMySites(ds, f.supervisor1.id)).map((x) => x.id)).toEqual([f.siteA1]);
  });

  it('opens one site only when it is theirs, and shows today at a glance', async () => {
    expect((await getMySite(ds, f.supervisor1.id, f.siteA1))?.id).toBe(f.siteA1);
    expect(await getMySite(ds, f.supervisor1.id, f.siteA2)).toBeNull();
    expect(await getMySite(ds, f.supervisor1.id, randomUUID())).toBeNull();
    expect(await getMySite(ds, f.unlinked.id, f.siteA1)).toBeNull();

    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });
    const before = (await listMySites(ds, f.supervisor1.id))[0]!;
    expect(before).toMatchObject({ tasksToday: 0, progressToday: false });
    await createPlanTask(
      ds,
      planTaskSchema.parse({
        siteId: f.siteA1,
        title: 'Today task',
        details: '',
        startDate: '2026-01-01',
        endDate: '2099-01-01',
        sortOrder: '',
      }),
      f.admin,
    );
    await createProgress(
      ds,
      createProgressSchema.parse({
        siteId: f.siteA1,
        workDate: today,
        description: 'Work today',
        labourerCount: 3,
        photoFileIds: [],
      }),
      f.supervisor1.actor,
    );
    expect((await listMySites(ds, f.supervisor1.id))[0]).toMatchObject({
      tasksToday: 1,
      progressToday: true,
    });
  });
});

describe('assertCanWorkOnSite', () => {
  it('lets the admin and the linked supervisor in, and nobody else', async () => {
    await expect(assertCanWorkOnSite(ds, f.admin, f.siteA1)).resolves.toBeUndefined();
    await expect(assertCanWorkOnSite(ds, f.supervisor1.actor, f.siteA1)).resolves.toBeUndefined();
    for (const who of [f.supervisor2.actor, f.unlinked.actor, f.manager.actor, f.userA.actor])
      await expect(assertCanWorkOnSite(ds, who, f.siteA1), who.fullName).rejects.toThrow();
  });

  it('refuses a site that does not exist, even for the admin', async () => {
    await expect(assertCanWorkOnSite(ds, f.admin, randomUUID())).rejects.toThrow();
  });

  it('decides by the user id and the link in the database', async () => {
    const asUser1 = { ...f.supervisor2.actor, id: f.supervisor1.id };
    await expect(assertCanWorkOnSite(ds, asUser1, f.siteA1)).resolves.toBeUndefined();
    await expect(assertCanWorkOnSite(ds, asUser1, f.siteA2)).rejects.toThrow();
  });
});

describe('supervisor files', () => {
  it('reads progress photos of their own site only', async () => {
    const photo = await addFile(ds, f.admin.id, 'PROGRESS_PHOTO');
    const otherPhoto = await addFile(ds, f.admin.id, 'PROGRESS_PHOTO');
    const unsaved = await addFile(ds, f.admin.id, 'PROGRESS_PHOTO');
    f.fileIds.push(photo, otherPhoto, unsaved);
    const day = (n: number) => `2026-06-0${n}`;
    await createProgress(
      ds,
      createProgressSchema.parse({
        siteId: f.siteA1,
        workDate: day(1),
        description: 'On my site',
        labourerCount: 1,
        photoFileIds: [photo],
      }),
      f.admin,
    );
    await createProgress(
      ds,
      createProgressSchema.parse({
        siteId: f.siteA2,
        workDate: day(1),
        description: 'On their site',
        labourerCount: 1,
        photoFileIds: [otherPhoto],
      }),
      f.admin,
    );
    expect(await supervisorCanReadFile(ds, f.supervisor1.id, photo)).toBe(true);
    expect(await supervisorCanReadFile(ds, f.supervisor1.id, otherPhoto)).toBe(false);
    expect(await supervisorCanReadFile(ds, f.supervisor1.id, unsaved)).toBe(false);
    expect(await supervisorCanReadFile(ds, f.supervisor2.id, photo)).toBe(false);
    expect(await supervisorCanReadFile(ds, f.unlinked.id, photo)).toBe(false);
    expect(await supervisorCanReadFile(ds, f.manager.id, photo)).toBe(false);
  });

  it('reads a progress photo they uploaded and have not saved yet, but not other purposes', async () => {
    const fresh = await addFile(ds, f.supervisor1.id, 'PROGRESS_PHOTO');
    const slip = await addFile(ds, f.supervisor1.id, 'PAYMENT_SLIP');
    const sitePhoto = await addFile(ds, f.supervisor1.id, 'SITE_PHOTO');
    const nic = await addFile(ds, f.supervisor1.id, 'EMPLOYEE_NIC');
    f.fileIds.push(fresh, slip, sitePhoto, nic);
    expect(await supervisorCanReadFile(ds, f.supervisor1.id, fresh)).toBe(true);
    expect(await supervisorCanReadFile(ds, f.supervisor2.id, fresh)).toBe(false);
    for (const other of [slip, sitePhoto, nic])
      expect(await supervisorCanReadFile(ds, f.supervisor1.id, other)).toBe(false);
  });

  it('may upload progress photos only with a linked employee on an active account', async () => {
    expect(await canUploadProgressPhoto(ds, f.supervisor1.id)).toBe(true);
    expect(await canUploadProgressPhoto(ds, f.unlinked.id)).toBe(false);
    expect(await canUploadProgressPhoto(ds, f.manager.id)).toBe(false);
    expect(await canUploadProgressPhoto(ds, f.userA.id)).toBe(false);
    await ds.query(`UPDATE users SET "isActive" = false WHERE id = $1`, [f.supervisor2.id]);
    expect(await canUploadProgressPhoto(ds, f.supervisor2.id)).toBe(false);
    await ds.query(`UPDATE users SET "isActive" = true WHERE id = $1`, [f.supervisor2.id]);
  });
});
