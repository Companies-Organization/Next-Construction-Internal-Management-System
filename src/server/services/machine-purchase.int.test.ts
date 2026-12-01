/** A bought machine charged to a site: Machine purchase in the site's costs (test database only). */
import Decimal from 'decimal.js';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { money } from '@/lib/site-money';
import { t } from '@/lib/strings/en';
import { createMachineSchema, updateMachineSchema } from '@/lib/validation/machine';
import { MachineCategory } from '@/server/entities';
import { openTestDb } from '@/test/db';
import { dropWorkFixture, makeWorkFixture, type WorkFixture } from '@/test/work-fixture';
import {
  createMachine,
  deleteMachine,
  getMachine,
  machineFormOptions,
  updateMachine,
} from './machine.service';
import { siteCosts } from './site-costs.service';
import { deleteSite } from './site.service';

let ds: DataSource;
let f: WorkFixture;
let categoryId = '';
const machines: string[] = [];

beforeAll(async () => {
  ds = await openTestDb();
  f = await makeWorkFixture(ds);
  categoryId = (await ds.getRepository(MachineCategory).save({ name: `Cat ${f.tag}` })).id;
});

afterAll(async () => {
  await ds.query(`DELETE FROM machine_status_events WHERE "machineId" = ANY($1)`, [machines]);
  await ds.query(`DELETE FROM machine_movements WHERE "machineId" = ANY($1)`, [machines]);
  await ds.query(`DELETE FROM machines WHERE id = ANY($1)`, [machines]);
  await ds.query(`DELETE FROM machine_categories WHERE id = $1`, [categoryId]);
  await dropWorkFixture(ds, f);
  await ds.destroy();
});

const fields = (over: Record<string, unknown> = {}) => ({
  name: `Roller ${f.tag}`,
  categoryId,
  brand: '',
  model: '',
  serialNo: '',
  registrationNo: '',
  purchaseDate: '2026-11-20',
  purchasePrice: '500000',
  purchasedFrom: '',
  purchaseLocation: '',
  warrantyUntil: '',
  meterUnit: 'NONE',
  meterReading: '',
  conditionNotes: '',
  photoFileIds: [],
  notes: '',
  chargeToSite: false,
  chargeSiteId: '',
  ...over,
});

async function add(over: Record<string, unknown> = {}) {
  const { id } = await createMachine(
    ds,
    createMachineSchema.parse({
      ...fields(over),
      status: 'WORKING',
      locationType: 'STORE',
      siteId: '',
      startDate: '2026-11-20',
    }),
    f.admin,
  );
  machines.push(id);
  return id;
}

const edit = (id: string, over: Record<string, unknown>) =>
  updateMachine(ds, id, updateMachineSchema.parse({ id, ...fields(over) }), f.admin);

const site = async (id: string) => (await siteCosts(ds, [id])).get(id)!;
const plus = (a: string, b: string) => money(new Decimal(a).plus(b));

describe('machine purchase charged to a site', () => {
  it('adds the price as Machine purchase and to paid out; a price change changes it; untick removes it; moving to site B moves it', async () => {
    const a0 = await site(f.siteA1);
    const b0 = await site(f.siteA2);
    const id = await add({ chargeToSite: true, chargeSiteId: f.siteA1 });
    const a1 = await site(f.siteA1);
    expect(a1.machinePurchase).toBe(plus(a0.machinePurchase, '500000'));
    expect(a1.paidOut).toBe(plus(a0.paidOut, '500000'));
    expect(a1.total).toBe(plus(a0.total, '500000'));
    expect((await getMachine(ds, id))!.chargeSiteId).toBe(f.siteA1);

    await edit(id, { chargeToSite: true, chargeSiteId: f.siteA1, purchasePrice: '450000' });
    expect((await site(f.siteA1)).machinePurchase).toBe(plus(a0.machinePurchase, '450000'));

    await edit(id, { chargeToSite: true, chargeSiteId: f.siteA2, purchasePrice: '450000' });
    expect((await site(f.siteA1)).machinePurchase).toBe(a0.machinePurchase);
    expect((await site(f.siteA2)).machinePurchase).toBe(plus(b0.machinePurchase, '450000'));

    await edit(id, { chargeToSite: false, chargeSiteId: f.siteA2, purchasePrice: '450000' });
    expect((await site(f.siteA2)).machinePurchase).toBe(b0.machinePurchase);
    expect((await getMachine(ds, id))!.chargeSiteId).toBeNull();
  });

  it('writes a history line on each site the charge arrives at or leaves', async () => {
    const lines = async (siteId: string) =>
      (await ds.query(
        `SELECT "oldValue"->>'machinePurchase' AS old, "newValue"->>'machinePurchase' AS new
           FROM audit_logs WHERE "entityType" = 'Site' AND "entityId" = $1
            AND "newValue" ? 'machinePurchase' ORDER BY "createdAt"`,
        [siteId],
      )) as { old: string | null; new: string | null }[];
    const a0 = (await lines(f.siteA1)).length;
    const b0 = (await lines(f.siteA2)).length;
    const id = await add({ chargeToSite: true, chargeSiteId: f.siteA1 });
    expect((await lines(f.siteA1)).slice(a0)).toEqual([
      { old: null, new: expect.stringContaining('500,000') },
    ]);
    await edit(id, { chargeToSite: true, chargeSiteId: f.siteA2, purchasePrice: '450000' });
    expect((await lines(f.siteA1)).slice(a0 + 1)).toEqual([
      { old: expect.stringContaining('500,000'), new: null },
    ]);
    expect((await lines(f.siteA2)).slice(b0)).toEqual([
      { old: null, new: expect.stringContaining('450,000') },
    ]);
    await edit(id, { chargeToSite: false, chargeSiteId: '', purchasePrice: '450000' });
    expect((await lines(f.siteA2)).slice(b0 + 1)).toEqual([
      { old: expect.stringContaining('450,000'), new: null },
    ]);
  });

  it('not ticked is a company asset: no site cost', async () => {
    const a0 = await site(f.siteA1);
    await add({ chargeToSite: false });
    expect((await site(f.siteA1)).total).toBe(a0.total);
  });

  it('clearing the price while ticked is refused (schema, and the database check)', async () => {
    expect(
      updateMachineSchema.safeParse({
        id: f.siteA1,
        ...fields({ chargeToSite: true, chargeSiteId: f.siteA1, purchasePrice: '' }),
      }).success,
    ).toBe(false);
    const id = await add({ chargeToSite: true, chargeSiteId: f.siteA1 });
    await expect(
      ds.query(`UPDATE machines SET "purchasePrice" = NULL WHERE id = $1`, [id]),
    ).rejects.toThrow();
  });

  it('deleteMachine and deleteSite are refused while charged; a cancelled site is not choosable but is kept on edit', async () => {
    const id = await add({ chargeToSite: true, chargeSiteId: f.siteB });
    await expect(deleteMachine(ds, id, f.admin)).rejects.toThrow(
      t.machines.errors.chargedCannotDelete,
    );
    await expect(deleteSite(ds, f.siteB, f.admin)).rejects.toThrow();

    await ds.query(`UPDATE sites SET status = 'CANCELLED' WHERE id = $1`, [f.siteB]);
    const options = await machineFormOptions(ds, undefined, null);
    expect(options.chargeSites.map((s) => s.value)).not.toContain(f.siteB);
    expect(
      (await machineFormOptions(ds, undefined, f.siteB)).chargeSites.map((s) => s.value),
    ).toContain(f.siteB);
    // Kept on edit; refused for a new charge.
    await edit(id, { chargeToSite: true, chargeSiteId: f.siteB, notes: 'still charged' });
    await expect(add({ chargeToSite: true, chargeSiteId: f.siteB })).rejects.toMatchObject({
      fieldErrors: { chargeSiteId: [expect.stringContaining('cancelled')] },
    });
    await ds.query(`UPDATE sites SET status = 'IN_PROGRESS' WHERE id = $1`, [f.siteB]);
  });
});
