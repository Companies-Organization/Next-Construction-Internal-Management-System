/**
 * A refused supplier payment shows its error on the bill that was typed in (test database only).
 */
import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { formatLkr } from '@/lib/money';
import { t } from '@/lib/strings/en';
import { clientSchema } from '@/lib/validation/client';
import { siteSchema } from '@/lib/validation/site';
import { deliverySchema, supplierPaymentSchema, supplierSchema } from '@/lib/validation/supplier';
import { ContractType, Material, SiteWorkType, SupplierType } from '@/server/entities';
import { openTestDb } from '@/test/db';
import { createClient } from './client.service';
import { createSite } from './site.service';
import {
  createDelivery,
  createSupplier,
  listSupplierPayments,
  recordSupplierPayment,
  unpaidBills,
} from './supplier.service';
import type { Actor } from './types';

const actor: Actor = { id: randomUUID(), fullName: 'Int Test', role: 'ADMIN' };
const tag = randomUUID().slice(0, 8);
const suppliers: string[] = [];
const ids = { contract: '', work: '', supplierType: '', material: '', client: '', site: '' };

let ds: DataSource;

/** A new supplier with two open bills: Rs 1,000 (older) and Rs 2,000 (newer). */
async function supplierWithTwoBills() {
  const { id: supplierId } = await createSupplier(
    ds,
    supplierSchema.parse({
      name: `Supplier ${tag} ${suppliers.length}`,
      typeId: ids.supplierType,
      ownerName: 'Test Owner',
      phones: [{ number: '077 123 4567', label: 'MOBILE', isPrimary: true }],
      province: 'Central',
      district: 'Kandy',
      city: 'Kandy',
      status: 'ACTIVE',
    }),
    actor,
  );
  suppliers.push(supplierId);
  const bills: string[] = [];
  for (const [deliveryDate, unitPrice] of [
    ['2026-01-05', '1000'],
    ['2026-01-06', '2000'],
  ]) {
    const { id } = await createDelivery(
      ds,
      deliverySchema.parse({
        supplierId,
        siteId: ids.site,
        driverId: null,
        deliveryDate,
        billFileId: null,
        items: [{ materialId: ids.material, quantity: '1', unitPrice }],
      }),
      actor,
    );
    bills.push(id);
  }
  return { supplierId, older: bills[0]!, newer: bills[1]! };
}

/** Pays with the amounts as typed in the dialog, one per bill, oldest first. */
const pay = (supplierId: string, amount: string, typed: [string, string][]) =>
  recordSupplierPayment(
    ds,
    supplierPaymentSchema.parse({
      supplierId,
      paymentDate: '2026-01-10',
      amount,
      method: 'CASH',
      referenceNo: '',
      notes: '',
      allocations: typed.map(([deliveryId, a]) => ({ deliveryId, amount: a })),
    }),
    actor,
  );

beforeAll(async () => {
  ds = await openTestDb();
  ids.contract = (
    await ds.getRepository(ContractType).save({ name: `CT ${tag}`, includesMaterials: true })
  ).id;
  ids.work = (await ds.getRepository(SiteWorkType).save({ name: `WT ${tag}` })).id;
  ids.supplierType = (await ds.getRepository(SupplierType).save({ name: `ST ${tag}` })).id;
  ids.material = (await ds.getRepository(Material).save({ name: `MT ${tag}`, unit: 'BAG' })).id;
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
});

afterAll(async () => {
  const q = (sql: string, list: string[]) => ds.query(sql, [list]);
  await q(`DELETE FROM supplier_payments WHERE "supplierId" = ANY($1)`, suppliers);
  await q(
    `DELETE FROM delivery_items WHERE "deliveryId" IN
       (SELECT id FROM deliveries WHERE "supplierId" = ANY($1))`,
    suppliers,
  );
  await q(`DELETE FROM deliveries WHERE "supplierId" = ANY($1)`, suppliers);
  await q(`DELETE FROM supplier_phones WHERE "supplierId" = ANY($1)`, suppliers);
  await q(`DELETE FROM suppliers WHERE id = ANY($1)`, suppliers);
  await q(`DELETE FROM sites WHERE id = ANY($1)`, [ids.site]);
  await q(`DELETE FROM client_phones WHERE "clientId" = ANY($1)`, [ids.client]);
  await q(`DELETE FROM clients WHERE id = ANY($1)`, [ids.client]);
  await q(`DELETE FROM contract_types WHERE id = ANY($1)`, [ids.contract]);
  await q(`DELETE FROM site_work_types WHERE id = ANY($1)`, [ids.work]);
  await q(`DELETE FROM supplier_types WHERE id = ANY($1)`, [ids.supplierType]);
  await q(`DELETE FROM materials WHERE id = ANY($1)`, [ids.material]);
  await ds.query(`DELETE FROM audit_logs WHERE "userId" = $1`, [actor.id]);
  await ds.destroy();
});

describe('a refused supplier payment points at the bill that was typed in', () => {
  it('puts the overpay error on the second bill when the first is blank', async () => {
    const s = await supplierWithTwoBills();

    await expect(
      pay(s.supplierId, '2500', [
        [s.older, ''],
        [s.newer, '2500'],
      ]),
    ).rejects.toMatchObject({
      fieldErrors: {
        'allocations.1.amount': [t.suppliers.errors.moreThanBill(formatLkr('2000.00'))],
      },
    });
    expect(await listSupplierPayments(ds, s.supplierId)).toHaveLength(0);
  });

  it('puts "no longer open" on the second bill when the first is blank', async () => {
    const s = await supplierWithTwoBills();
    const secondOnly: [string, string][] = [
      [s.older, ''],
      [s.newer, '2000'],
    ];
    await pay(s.supplierId, '2000', secondOnly);

    // The same dialog sent again, still listing the bill that is now paid.
    await expect(pay(s.supplierId, '2000', secondOnly)).rejects.toMatchObject({
      fieldErrors: { 'allocations.1.amount': [t.suppliers.errors.billNotOpen] },
    });
    expect(await listSupplierPayments(ds, s.supplierId)).toHaveLength(1);
  });

  it('saves only the bill with an amount', async () => {
    const s = await supplierWithTwoBills();
    await pay(s.supplierId, '500', [
      [s.older, ''],
      [s.newer, '500'],
    ]);

    const open = await unpaidBills(ds, s.supplierId);
    expect(open.map((b) => [b.id, b.paid, b.balance])).toEqual([
      [s.older, '0.00', '1000.00'],
      [s.newer, '500.00', '1500.00'],
    ]);
  });
});
