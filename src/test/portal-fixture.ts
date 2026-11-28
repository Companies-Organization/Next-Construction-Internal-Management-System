/** Rows for the portal integration tests (test database only). Everything is removed by `drop`. */
import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import type { FilePurpose } from '@/lib/files';
import { clientSchema } from '@/lib/validation/client';
import { siteSchema } from '@/lib/validation/site';
import { ContractType, SiteWorkType } from '@/server/entities';
import { createClient } from '@/server/services/client.service';
import { createPortalUser } from '@/server/services/portal-user.service';
import { createSite, savePaymentPlan } from '@/server/services/site.service';
import type { Actor } from '@/server/services/types';
import { paymentPlanSchema } from '@/lib/validation/site';

export interface PortalFixture {
  tag: string;
  admin: Actor;
  clientA: string;
  clientB: string;
  /** Contract Rs 1,000,000; stages Advance 400,000 and Final 600,000. */
  siteA1: string;
  stageAdvance: string;
  stageFinal: string;
  siteA2: string;
  siteB: string;
  userA: { id: string; username: string; actor: Actor };
  userB: { id: string; username: string; actor: Actor };
  fileIds: string[];
}

export async function addFile(
  ds: DataSource,
  createdBy: string | null,
  purpose: FilePurpose = 'PAYMENT_SLIP',
): Promise<string> {
  const [{ id }] = (await ds.query(
    `INSERT INTO stored_files ("storageKey", "originalName", "mimeType", "sizeBytes", purpose, "createdBy")
     VALUES ($1, 'slip.png', 'image/png', 10, $2, $3) RETURNING id`,
    [`int/${randomUUID()}.png`, purpose, createdBy],
  )) as [{ id: string }];
  return id;
}

export async function makeFixture(ds: DataSource): Promise<PortalFixture> {
  const tag = randomUUID().slice(0, 8);
  const admin: Actor = { id: randomUUID(), fullName: 'Int Admin', role: 'ADMIN' };
  const contract = await ds
    .getRepository(ContractType)
    .save({ name: `CT ${tag}`, includesMaterials: true });
  const work = await ds.getRepository(SiteWorkType).save({ name: `WT ${tag}` });

  const client = async (name: string) =>
    (
      await createClient(
        ds,
        clientSchema.parse({
          clientType: 'COMPANY',
          companyName: `Client ${name} ${tag}`,
          firstName: 'Test',
          lastName: name,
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
        admin,
      )
    ).id;
  const site = async (clientId: string, name: string) =>
    (
      await createSite(
        ds,
        siteSchema.parse({
          name: `Site ${name} ${tag}`,
          clientId,
          workTypeId: work.id,
          contractTypeId: contract.id,
          status: 'IN_PROGRESS',
          addressLine: '1 Test Road',
          city: 'Kandy',
          district: 'Kandy',
          province: 'Central',
          startDate: '2026-01-01',
          contractValue: '1000000',
        }),
        admin,
      )
    ).id;

  const clientA = await client('A');
  const clientB = await client('B');
  const siteA1 = await site(clientA, 'A1');
  const siteA2 = await site(clientA, 'A2');
  const siteB = await site(clientB, 'B');

  await savePaymentPlan(
    ds,
    paymentPlanSchema.parse({
      siteId: siteA1,
      stages: [
        { id: null, name: 'Advance', basis: 'FIXED', amount: '400000' },
        { id: null, name: 'Final', basis: 'FIXED', amount: '600000' },
      ],
    }),
    admin,
  );
  const stages = (await ds.query(`SELECT id, name FROM site_payment_stages WHERE "siteId" = $1`, [
    siteA1,
  ])) as { id: string; name: string }[];

  const user = async (clientId: string, name: string) => {
    const { user: u } = await createPortalUser(
      ds,
      { clientId, username: `int.${name}.${tag}`, fullName: `Portal ${name}` },
      admin,
    );
    return {
      id: u.id,
      username: u.username,
      actor: { id: u.id, fullName: u.fullName, role: 'CLIENT' as const },
    };
  };

  return {
    tag,
    admin,
    clientA,
    clientB,
    siteA1,
    stageAdvance: stages.find((s) => s.name === 'Advance')!.id,
    stageFinal: stages.find((s) => s.name === 'Final')!.id,
    siteA2,
    siteB,
    userA: await user(clientA, 'a'),
    userB: await user(clientB, 'b'),
    fileIds: [],
  };
}

export async function dropFixture(ds: DataSource, f: PortalFixture): Promise<void> {
  const sites = [f.siteA1, f.siteA2, f.siteB];
  const clients = [f.clientA, f.clientB];
  const users = (
    (await ds.query(`SELECT id FROM users WHERE "clientId" = ANY($1)`, [clients])) as {
      id: string;
    }[]
  ).map((u) => u.id);
  const q = (sql: string, list: string[]) => ds.query(sql, [list]);
  await q(`DELETE FROM client_payment_requests WHERE "siteId" = ANY($1)`, sites);
  await q(`DELETE FROM client_payments WHERE "siteId" = ANY($1)`, sites);
  await q(`DELETE FROM site_payment_stages WHERE "siteId" = ANY($1)`, sites);
  await q(`DELETE FROM site_variations WHERE "siteId" = ANY($1)`, sites);
  const [{ contract, work }] = (await ds.query(
    `SELECT min("contractTypeId"::text) AS contract, min("workTypeId"::text) AS work
       FROM sites WHERE id = ANY($1)`,
    [sites],
  )) as [{ contract: string; work: string }];
  await q(`DELETE FROM sites WHERE id = ANY($1)`, sites);
  await q(`DELETE FROM refresh_tokens WHERE "userId" = ANY($1)`, users);
  await q(`DELETE FROM users WHERE "clientId" = ANY($1)`, clients);
  await q(`DELETE FROM client_phones WHERE "clientId" = ANY($1)`, clients);
  await q(`DELETE FROM clients WHERE id = ANY($1)`, clients);
  await ds.query(`DELETE FROM stored_files WHERE "createdBy" = ANY($1) OR id = ANY($2)`, [
    users,
    f.fileIds,
  ]);
  await ds.query(`DELETE FROM contract_types WHERE id = $1`, [contract]);
  await ds.query(`DELETE FROM site_work_types WHERE id = $1`, [work]);
  await ds.query(`DELETE FROM audit_logs WHERE "userId" = ANY($1) OR "entityId" = ANY($2)`, [
    [f.admin.id, ...users],
    [...sites, ...clients, ...users],
  ]);
}
