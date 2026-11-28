/**
 * A site can finish with machines still on it; they wait to return (test database only).
 */
import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { clientSchema } from '@/lib/validation/client';
import { createMachineSchema, moveMachineSchema } from '@/lib/validation/machine';
import { siteSchema } from '@/lib/validation/site';
import { ContractType, MachineCategory, SiteWorkType } from '@/server/entities';
import { openTestDb } from '@/test/db';
import { createClient } from './client.service';
import {
  countMachinesWaitingReturn,
  createMachine,
  getMachine,
  listMachines,
  moveMachine,
} from './machine.service';
import { createSite, updateSite } from './site.service';
import type { Actor } from './types';

const actor: Actor = { id: randomUUID(), fullName: 'Int Finished Site', role: 'ADMIN' };
const tag = randomUUID().slice(0, 8);
const ids = { contract: '', work: '', category: '', client: '', site: '' };
const machineIds: string[] = [];
let ds: DataSource;
let site: ReturnType<typeof siteSchema.parse>;

const newMachine = async (at: 'STORE' | 'SITE') => {
  const { id } = await createMachine(
    ds,
    createMachineSchema.parse({
      name: `Mixer ${tag}`,
      meterUnit: 'NONE',
      categoryId: ids.category,
      status: 'WORKING',
      locationType: at,
      siteId: at === 'SITE' ? ids.site : '',
      startDate: '2026-03-10',
    }),
    actor,
  );
  machineIds.push(id);
  return id;
};

const waitingFilter = {
  columnFilters: [{ id: 'waitingToReturn', value: ['true'] }],
  pageSize: 500,
};

beforeAll(async () => {
  ds = await openTestDb();
  ids.contract = (
    await ds.getRepository(ContractType).save({ name: `CT ${tag}`, includesMaterials: true })
  ).id;
  ids.work = (await ds.getRepository(SiteWorkType).save({ name: `WT ${tag}` })).id;
  ids.category = (await ds.getRepository(MachineCategory).save({ name: `MC ${tag}` })).id;
  ids.client = (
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
  site = siteSchema.parse({
    name: `Site ${tag}`,
    clientId: ids.client,
    workTypeId: ids.work,
    contractTypeId: ids.contract,
    status: 'IN_PROGRESS',
    addressLine: '1 Test Road',
    city: 'Kandy',
    district: 'Kandy',
    province: 'Central',
    startDate: '2026-01-01',
    contractValue: '1000000',
  });
  ids.site = (await createSite(ds, site, actor)).id;
});

afterAll(async () => {
  for (const id of machineIds) {
    await ds.query(`DELETE FROM machine_status_events WHERE "machineId" = $1`, [id]);
    await ds.query(`DELETE FROM machine_movements WHERE "machineId" = $1`, [id]);
    await ds.query(`DELETE FROM machines WHERE id = $1`, [id]);
  }
  await ds.query(`DELETE FROM sites WHERE id = $1`, [ids.site]);
  await ds.query(`DELETE FROM client_phones WHERE "clientId" = $1`, [ids.client]);
  await ds.query(`DELETE FROM clients WHERE id = $1`, [ids.client]);
  await ds.query(`DELETE FROM contract_types WHERE id = $1`, [ids.contract]);
  await ds.query(`DELETE FROM site_work_types WHERE id = $1`, [ids.work]);
  await ds.query(`DELETE FROM machine_categories WHERE id = $1`, [ids.category]);
  await ds.query(`DELETE FROM audit_logs WHERE "userId" = $1`, [actor.id]);
  await ds.destroy();
});

describe('finishing a site with machines on it', () => {
  let onSite: string;
  let inStore: string;

  it('is allowed, and the machine waits to return', async () => {
    onSite = await newMachine('SITE');
    inStore = await newMachine('STORE');
    const before = await countMachinesWaitingReturn(ds);

    await updateSite(
      ds,
      ids.site,
      { ...site, status: 'COMPLETED', actualEndDate: '2026-04-01' },
      actor,
    );

    expect((await getMachine(ds, onSite))?.waitingToReturn).toBe(true);
    expect((await getMachine(ds, inStore))?.waitingToReturn).toBe(false);
    expect(await countMachinesWaitingReturn(ds)).toBe(before + 1);
    const listed = await listMachines(ds, waitingFilter);
    expect(listed.rows.map((r) => r.id)).toContain(onSite);
    expect(listed.rows.map((r) => r.id)).not.toContain(inStore);
  });

  it('still refuses moving a machine into the finished site', async () => {
    const move = moveMachineSchema.parse({
      machineId: inStore,
      toType: 'SITE',
      toSiteId: ids.site,
      movedOn: '2026-04-02',
    });
    await expect(moveMachine(ds, move, actor)).rejects.toMatchObject({
      fieldErrors: { toSiteId: [expect.stringContaining('Machines can only go to running sites')] },
    });
  });

  it('lets the machine come back to the store on a later day', async () => {
    await moveMachine(
      ds,
      moveMachineSchema.parse({ machineId: onSite, toType: 'STORE', movedOn: '2026-04-03' }),
      actor,
    );
    expect((await getMachine(ds, onSite))?.waitingToReturn).toBe(false);
    const listed = await listMachines(ds, waitingFilter);
    expect(listed.rows.map((r) => r.id)).not.toContain(onSite);
  });
});
