/**
 * Dates in refusal messages, history texts and the security log show as DD/MM/YYYY
 * (test database only).
 */
import { randomInt, randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assignSchema } from '@/lib/validation/attendance';
import { clientSchema } from '@/lib/validation/client';
import { employeeSchema } from '@/lib/validation/employee';
import { listQuerySchema } from '@/lib/validation/list-query';
import {
  createMachineSchema,
  maintenanceSchema,
  moveMachineSchema,
  updateMachineSchema,
} from '@/lib/validation/machine';
import { siteSchema, variationSchema } from '@/lib/validation/site';
import { ContractType, EmployeeType, MachineCategory, SiteWorkType } from '@/server/entities';
import { openTestDb } from '@/test/db';
import { listAuditLog } from './audit-log.service';
import { createClient } from './client.service';
import { createEmployee, updateEmployee } from './employee.service';
import { addMaintenance, createMachine, moveMachine, updateMachine } from './machine.service';
import { addVariation, createSite, deleteVariation } from './site.service';
import type { Actor } from './types';
import { assignEmployees } from './workforce.service';

const actor: Actor = { id: randomUUID(), fullName: 'Int Dates', role: 'ADMIN' };
const tag = randomUUID().slice(0, 8);
const ids = { contract: '', work: '', category: '', type: '', client: '', site: '' };
let ds: DataSource;
let employeeId: string;
let machineId: string;

const employee = (joinDate: string) =>
  employeeSchema.parse({
    firstName: 'Date',
    lastName: 'Tester',
    nic: `19901${String(randomInt(10_000_000)).padStart(7, '0')}`,
    primaryTypeId: ids.type,
    skillIds: [],
    skillLevel: 'SKILLED',
    employmentType: 'DAILY_WAGE',
    payRate: '3000',
    joinDate,
    status: 'ACTIVE',
    doNotRehire: false,
    phones: [{ number: '077 123 4567', label: 'MOBILE', isPrimary: true }],
    addressLine: '1 Test Road',
    city: 'Kandy',
    district: 'Kandy',
    province: 'Central',
  });
/** The same person every time: only the join date changes between saves. */
let person: ReturnType<typeof employee>;
const joinOn = (joinDate: string) => updateEmployee(ds, employeeId, { ...person, joinDate }, actor);

const machine = { name: `Mixer ${tag}`, meterUnit: 'NONE' } as const;

/** The history texts saved on a record, newest first. */
const saved = async (entityId: string) =>
  (
    (await ds.query(
      `SELECT concat("oldValue"::text, ' ', "newValue"::text) AS text FROM audit_logs
        WHERE "entityId" = $1 ORDER BY "createdAt" DESC`,
      [entityId],
    )) as { text: string }[]
  ).map((r) => r.text);

beforeAll(async () => {
  ds = await openTestDb();
  ids.contract = (
    await ds.getRepository(ContractType).save({ name: `CT ${tag}`, includesMaterials: true })
  ).id;
  ids.work = (await ds.getRepository(SiteWorkType).save({ name: `WT ${tag}` })).id;
  ids.category = (await ds.getRepository(MachineCategory).save({ name: `MC ${tag}` })).id;
  ids.type = (await ds.getRepository(EmployeeType).save({ name: `ET ${tag}` })).id;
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
  ids.site = (
    await createSite(
      ds,
      siteSchema.parse({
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
      }),
      actor,
    )
  ).id;

  person = employee('2026-01-05');
  employeeId = (await createEmployee(ds, person, actor)).id;
  await assignEmployees(
    ds,
    assignSchema.parse({ siteId: ids.site, employeeIds: [employeeId], startDate: '2026-02-10' }),
    actor,
  );
  machineId = (
    await createMachine(
      ds,
      createMachineSchema.parse({
        ...machine,
        categoryId: ids.category,
        status: 'WORKING',
        locationType: 'STORE',
        startDate: '2026-03-10',
      }),
      actor,
    )
  ).id;
});

afterAll(async () => {
  const q = (sql: string, id: string) => ds.query(sql, [id]);
  await q(`DELETE FROM site_assignments WHERE "employeeId" = $1`, employeeId);
  await q(`DELETE FROM employee_skills WHERE "employeeId" = $1`, employeeId);
  await q(`DELETE FROM employee_phones WHERE "employeeId" = $1`, employeeId);
  await q(`DELETE FROM employees WHERE id = $1`, employeeId);
  await q(`DELETE FROM machine_maintenance WHERE "machineId" = $1`, machineId);
  await q(`DELETE FROM machine_status_events WHERE "machineId" = $1`, machineId);
  await q(`DELETE FROM machine_movements WHERE "machineId" = $1`, machineId);
  await q(`DELETE FROM machines WHERE id = $1`, machineId);
  await q(`DELETE FROM site_variations WHERE "siteId" = $1`, ids.site);
  await q(`DELETE FROM sites WHERE id = $1`, ids.site);
  await q(`DELETE FROM client_phones WHERE "clientId" = $1`, ids.client);
  await q(`DELETE FROM clients WHERE id = $1`, ids.client);
  await q(`DELETE FROM contract_types WHERE id = $1`, ids.contract);
  await q(`DELETE FROM site_work_types WHERE id = $1`, ids.work);
  await q(`DELETE FROM machine_categories WHERE id = $1`, ids.category);
  await q(`DELETE FROM employee_types WHERE id = $1`, ids.type);
  await q(`DELETE FROM audit_logs WHERE "userId" = $1`, actor.id);
  await ds.destroy();
});

describe('refusal messages show DD/MM/YYYY', () => {
  it('join date after the first site assignment', async () => {
    await expect(joinOn('2026-02-20')).rejects.toMatchObject({
      fieldErrors: { joinDate: ['Cannot be after their first site assignment (10/02/2026).'] },
    });
  });

  it('purchase date after the first location date', async () => {
    const edit = updateMachineSchema.parse({
      ...machine,
      id: machineId,
      categoryId: ids.category,
      purchaseDate: '2026-03-15',
    });

    await expect(updateMachine(ds, machineId, edit, actor)).rejects.toMatchObject({
      fieldErrors: {
        purchaseDate: ["Cannot be after the machine's first location date (10/03/2026)."],
      },
    });
  });

  it('move dated before the last move', async () => {
    const move = moveMachineSchema.parse({
      machineId,
      toType: 'SITE',
      toSiteId: ids.site,
      movedOn: '2026-03-01',
    });

    await expect(moveMachine(ds, move, actor)).rejects.toMatchObject({
      fieldErrors: { movedOn: ['Cannot be before its last move (10/03/2026).'] },
    });
  });
});

describe('history and security log show DD/MM/YYYY', () => {
  it('maintenance history text', async () => {
    await addMaintenance(
      ds,
      maintenanceSchema.parse({
        machineId,
        date: '2026-03-12',
        type: 'REPAIR',
        description: 'Test repair',
        cost: '100',
      }),
      actor,
    );

    const [latest] = await saved(machineId);
    expect(latest).toContain('on 12/03/2026');
  });

  it('extra work history texts, added and removed', async () => {
    await addVariation(
      ds,
      variationSchema.parse({
        siteId: ids.site,
        date: '2026-03-13',
        description: 'Extra wall',
        amount: '500',
      }),
      actor,
    );
    expect((await saved(ids.site))[0]).toContain('(13/03/2026)');

    const [{ id }] = (await ds.query(`SELECT id FROM site_variations WHERE "siteId" = $1`, [
      ids.site,
    ])) as [{ id: string }];
    await deleteVariation(ds, id, actor);
    expect((await saved(ids.site))[0]).toContain('(13/03/2026)');
  });

  it('security log details for a changed date', async () => {
    await joinOn('2026-01-08');

    const log = await listAuditLog(
      ds,
      listQuerySchema.parse({ columnFilters: [{ id: 'userId', value: [actor.id] }] }),
    );

    const change = log.rows.find((r) => r.entityId === employeeId && r.action === 'UPDATE');
    expect(change?.details).toContain('joinDate: 05/01/2026 → 08/01/2026');
  });
});
