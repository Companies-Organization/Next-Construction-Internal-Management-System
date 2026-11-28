/** A client sees only their own sites, requests and files (test database only). */
import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { submitPaymentRequestSchema } from '@/lib/validation/payment-request';
import { openTestDb } from '@/test/db';
import { addFile, dropFixture, makeFixture, type PortalFixture } from '@/test/portal-fixture';
import { submitPaymentRequest } from './payment-request.service';
import {
  clientCanReadFile,
  getPortalDashboard,
  getPortalSite,
  listPortalSites,
} from './portal.service';

let ds: DataSource;
let f: PortalFixture;

const request = (siteId: string, slipFileId: string, amount = '1000') =>
  submitPaymentRequestSchema.parse({
    siteId,
    target: '',
    paymentDate: '2026-01-10',
    amount,
    method: 'BANK_TRANSFER',
    referenceNo: 'REF',
    note: '',
    slipFileId,
  });

beforeAll(async () => {
  ds = await openTestDb();
  f = await makeFixture(ds);
});
afterAll(async () => {
  await dropFixture(ds, f);
  await ds.destroy();
});

describe('sites', () => {
  it('lists only the sites of the signed-in client', async () => {
    const a = await listPortalSites(ds, f.clientA);
    expect(a.map((s) => s.id).sort()).toEqual([f.siteA1, f.siteA2].sort());
    const b = await listPortalSites(ds, f.clientB);
    expect(b.map((s) => s.id)).toEqual([f.siteB]);
  });

  it("another client's site id is not found", async () => {
    expect(await getPortalSite(ds, f.clientA, f.siteB)).toBeNull();
    expect(await getPortalSite(ds, f.clientB, f.siteA1)).toBeNull();
    expect(await getPortalSite(ds, f.clientA, randomUUID())).toBeNull();
  });

  it('shows the money summary, stages and no internal fields', async () => {
    const site = await getPortalSite(ds, f.clientA, f.siteA1);
    expect(site).not.toBeNull();
    expect(site!.totals).toMatchObject({
      totalDue: '1000000.00',
      received: '0.00',
      outstanding: '1000000.00',
    });
    expect(site!.stages.map((s) => s.name)).toEqual(['Advance', 'Final']);
    const json = JSON.stringify(site);
    for (const secret of ['budget', 'supervisor', 'profit', 'cost', 'createdBy'])
      expect(json).not.toContain(`"${secret}`);
  });
});

describe('dashboard', () => {
  it("adds up only the client's own projects and holds no internal fields", async () => {
    const a = await getPortalDashboard(ds, f.clientA);
    expect(a.rows.map((r) => r.id).sort()).toEqual([f.siteA1, f.siteA2].sort());
    expect(a.projects.total).toBe(2);
    const b = await getPortalDashboard(ds, f.clientB);
    expect(b.rows.map((r) => r.id)).toEqual([f.siteB]);
    const json = JSON.stringify(a);
    expect(json).not.toContain(f.siteB);
    for (const secret of ['budget', 'supervisor', 'profit', 'cost', 'createdBy', 'savedBy'])
      expect(json).not.toContain(`"${secret}`);
  });
});

describe('requests', () => {
  it("cannot be sent for another client's site, and are not shown to another client", async () => {
    const slipB = await addFile(ds, f.userB.id);
    f.fileIds.push(slipB);
    await expect(
      submitPaymentRequest(ds, f.clientB, request(f.siteA1, slipB), f.userB.actor),
    ).rejects.toThrow('Site not found');

    const slipA = await addFile(ds, f.userA.id);
    f.fileIds.push(slipA);
    await submitPaymentRequest(ds, f.clientA, request(f.siteA1, slipA), f.userA.actor);
    expect((await getPortalSite(ds, f.clientA, f.siteA1))!.requests).toHaveLength(1);
    expect((await listPortalSites(ds, f.clientB)).every((s) => s.pendingRequests === 0)).toBe(true);
  });

  it('cannot use a slip that another user uploaded', async () => {
    const theirs = await addFile(ds, f.userB.id);
    f.fileIds.push(theirs);
    await expect(
      submitPaymentRequest(ds, f.clientA, request(f.siteA1, theirs), f.userA.actor),
    ).rejects.toMatchObject({ fieldErrors: { slipFileId: expect.any(Array) } });
  });
});

describe('files', () => {
  const can = (clientId: string, userId: string, fileId: string) =>
    clientCanReadFile(ds, { clientId, userId }, fileId);

  it('a slip just uploaded by the user can be previewed by them only', async () => {
    const slip = await addFile(ds, f.userA.id);
    f.fileIds.push(slip);
    expect(await can(f.clientA, f.userA.id, slip)).toBe(true);
    expect(await can(f.clientB, f.userB.id, slip)).toBe(false);
  });

  it("a site photo is readable by the site's client only", async () => {
    const photo = await addFile(ds, null, 'SITE_PHOTO');
    f.fileIds.push(photo);
    expect(await can(f.clientA, f.userA.id, photo)).toBe(false);
    await ds.query(`UPDATE sites SET "photoFileIds" = $2 WHERE id = $1`, [f.siteA1, [photo]]);
    expect(await can(f.clientA, f.userA.id, photo)).toBe(true);
    expect(await can(f.clientB, f.userB.id, photo)).toBe(false);
  });

  it("a slip on a client's payment is readable by that client only", async () => {
    const slip = await addFile(ds, f.admin.id);
    f.fileIds.push(slip);
    await ds.query(
      `INSERT INTO client_payments ("receiptNo", "siteId", "clientId", "paymentDate", amount, method, "slipFileId", status)
       VALUES ($1, $2, $3, '2026-01-10', 100, 'CASH', $4, 'RECORDED')`,
      [`RCPT-T${f.tag}`, f.siteA1, f.clientA, slip],
    );
    expect(await can(f.clientA, f.userA.id, slip)).toBe(true);
    expect(await can(f.clientB, f.userB.id, slip)).toBe(false);
  });

  it('other files and unknown ids are not readable', async () => {
    const nic = await addFile(ds, f.userA.id, 'EMPLOYEE_NIC');
    f.fileIds.push(nic);
    expect(await can(f.clientA, f.userA.id, nic)).toBe(false);
    expect(await can(f.clientA, f.userA.id, randomUUID())).toBe(false);
  });
});
