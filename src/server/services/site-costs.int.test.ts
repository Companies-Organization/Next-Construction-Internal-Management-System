/**
 * Repair costs are charged to the site chosen on the repair (test database only).
 */
import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { clientSchema } from '@/lib/validation/client';
import {
  createMachineSchema,
  maintenanceSchema,
  moveMachineSchema,
} from '@/lib/validation/machine';
import { siteSchema } from '@/lib/validation/site';
import { ContractType, MachineCategory, SiteWorkType } from '@/server/entities';
import { migrations } from '@/server/migrations';
import { openTestDb } from '@/test/db';
import { createClient } from './client.service';
import { addMaintenance, createMachine, getMachine, moveMachine } from './machine.service';
import { siteCosts, siteRepairs } from './site-costs.service';
import { createSite } from './site.service';
import type { Actor } from './types';

const actor: Actor = { id: randomUUID(), fullName: 'Int Test', role: 'ADMIN' };
const tag = randomUUID().slice(0, 8);
const made = { machines: [] as string[], sites: [] as string[], clients: [] as string[] };
const lookups = { contract: '', work: '', category: '' };

let ds: DataSource;
let siteA: string;
let siteB: string;
let clientId: string;

async function newSite(name: string): Promise<string> {
  const { id } = await createSite(
    ds,
    siteSchema.parse({
      name: `${name} ${tag}`,
      clientId,
      workTypeId: lookups.work,
      contractTypeId: lookups.contract,
      status: 'IN_PROGRESS',
      addressLine: '1 Test Road',
      city: 'Kandy',
      district: 'Kandy',
      province: 'Central',
      startDate: '2026-01-01',
      contractValue: '1000000',
    }),
    actor,
  );
  made.sites.push(id);
  return id;
}

/** A machine that starts in the store on 2026-01-01. */
async function newMachine(): Promise<string> {
  const { id } = await createMachine(
    ds,
    createMachineSchema.parse({
      name: `Mixer ${tag} ${made.machines.length}`,
      categoryId: lookups.category,
      meterUnit: 'NONE',
      status: 'WORKING',
      locationType: 'STORE',
      startDate: '2026-01-01',
    }),
    actor,
  );
  made.machines.push(id);
  return id;
}

const move = (machineId: string, toSiteId: string | null, movedOn: string) =>
  moveMachine(
    ds,
    moveMachineSchema.parse({
      machineId,
      toType: toSiteId ? 'SITE' : 'STORE',
      toSiteId,
      movedOn,
    }),
    actor,
  );

const repair = (machineId: string, siteId: string | null, date: string, cost: string) =>
  addMaintenance(
    ds,
    maintenanceSchema.parse({
      machineId,
      siteId,
      date,
      type: 'REPAIR',
      description: 'Test repair',
      cost,
    }),
    actor,
  );

const repairsOf = async (siteId: string) => (await siteCosts(ds, [siteId])).get(siteId)!.repairs;

beforeAll(async () => {
  ds = await openTestDb();
  lookups.contract = (
    await ds.getRepository(ContractType).save({ name: `CT ${tag}`, includesMaterials: true })
  ).id;
  lookups.work = (await ds.getRepository(SiteWorkType).save({ name: `WT ${tag}` })).id;
  lookups.category = (await ds.getRepository(MachineCategory).save({ name: `MC ${tag}` })).id;
  clientId = (
    await createClient(
      ds,
      clientSchema.parse({
        clientType: 'COMPANY',
        companyName: `Client ${tag}`,
        firstName: 'Test',
        lastName: 'Client',
        origin: 'LOCAL',
        countryCode: 'LK',
        phones: [{ number: '077 123 4567', label: 'MOBILE', isPrimary: true }],
        emails: [],
        addressLine: '1 Test Road',
        city: 'Kandy',
        district: 'Kandy',
        province: 'Central',
        status: 'ACTIVE',
      }),
      actor,
    )
  ).id;
  made.clients.push(clientId);
  siteA = await newSite('Site A');
  siteB = await newSite('Site B');
});

afterAll(async () => {
  const q = (sql: string, ids: string[]) => ds.query(sql, [ids]);
  await q(`DELETE FROM machine_maintenance WHERE "machineId" = ANY($1)`, made.machines);
  await q(`DELETE FROM machine_status_events WHERE "machineId" = ANY($1)`, made.machines);
  await q(`DELETE FROM machine_movements WHERE "machineId" = ANY($1)`, made.machines);
  await q(`DELETE FROM machines WHERE id = ANY($1)`, made.machines);
  await q(`DELETE FROM sites WHERE id = ANY($1)`, made.sites);
  await q(`DELETE FROM client_phones WHERE "clientId" = ANY($1)`, made.clients);
  await q(`DELETE FROM clients WHERE id = ANY($1)`, made.clients);
  await q(`DELETE FROM contract_types WHERE id = ANY($1)`, [lookups.contract]);
  await q(`DELETE FROM site_work_types WHERE id = ANY($1)`, [lookups.work]);
  await q(`DELETE FROM machine_categories WHERE id = ANY($1)`, [lookups.category]);
  await ds.query(`DELETE FROM audit_logs WHERE "userId" = $1`, [actor.id]);
  await ds.destroy();
});

describe('repair costs are charged to the chosen site', () => {
  it('stays on the chosen site after a later move on the same day', async () => {
    const m = await newMachine();
    await move(m, siteA, '2026-01-10');
    await repair(m, siteA, '2026-01-10', '5000');
    await move(m, null, '2026-01-10');

    expect(await repairsOf(siteA)).toBe('5000.00');
    expect((await siteRepairs(ds, siteA)).map((r) => r.cost)).toEqual(['5000.00']);
    const detail = await getMachine(ds, m);
    expect(detail!.maintenance[0]!.siteId).toBe(siteA);
    expect(detail!.maintenance[0]!.chargedTo).toContain(`Site A ${tag}`);
  });

  it('charges no site when none is chosen, even while the machine is on one', async () => {
    const m = await newMachine();
    await move(m, siteB, '2026-01-12');
    await repair(m, null, '2026-01-12', '700');

    expect(await repairsOf(siteB)).toBe('0.00');
    expect((await getMachine(ds, m))!.maintenance[0]!.chargedTo).toBeNull();
  });

  it('can charge an earlier site the machine has since left', async () => {
    const m = await newMachine();
    await move(m, siteB, '2026-01-15');
    await move(m, null, '2026-01-16');
    await repair(m, siteB, '2026-01-18', '300');

    expect(await repairsOf(siteB)).toBe('300.00');
  });

  it('refuses a site the machine had not been on by that date', async () => {
    const m = await newMachine();
    await move(m, siteA, '2026-02-10');

    await expect(repair(m, siteB, '2026-02-12', '900')).rejects.toMatchObject({
      fieldErrors: { siteId: [expect.stringContaining('had not been on this site')] },
    });
    await expect(repair(m, siteA, '2026-02-09', '900')).rejects.toMatchObject({
      fieldErrors: { siteId: [expect.stringContaining('had not been on this site')] },
    });
  });

  it('migration keeps past figures: old repairs get the site the old rule gave', async () => {
    const m = await newMachine();
    await move(m, siteA, '2026-03-01');
    await repair(m, null, '2026-03-05', '111'); // old data: no chosen site yet
    await move(m, null, '2026-03-06');
    await repair(m, null, '2026-03-07', '222');

    const Migration = migrations.find((x) => x.name.startsWith('AddRepairSite'));
    expect(Migration).toBeDefined();
    const runner = ds.createQueryRunner();
    try {
      await new Migration!().down(runner);
      await new Migration!().up(runner);
    } finally {
      await runner.release();
    }
    const rows = (await ds.query(
      `SELECT cost::text AS cost, "siteId" FROM machine_maintenance WHERE "machineId" = $1 ORDER BY date`,
      [m],
    )) as { cost: string; siteId: string | null }[];
    expect(rows).toEqual([
      { cost: '111.00', siteId: siteA },
      { cost: '222.00', siteId: null },
    ]);
  });
});
