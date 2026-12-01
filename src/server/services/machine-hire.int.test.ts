/**
 * Machine hire: the day sheet, balances that grow, payments across deliveries and hires, locks,
 * edits and voids, site costs (test database only).
 */
import Decimal from 'decimal.js';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hireCharge, HIRE_RATE_TYPES, type HireRateType } from '@/lib/machine-hire';
import { money } from '@/lib/site-money';
import { allocateOldestFirst } from '@/lib/suppliers';
import { t } from '@/lib/strings/en';
import {
  finalTotalSchema,
  hireDaySchema,
  hireSchema,
  returnedSchema,
  updateHireSchema,
} from '@/lib/validation/machine-hire';
import { deliverySchema, supplierPaymentSchema, supplierSchema } from '@/lib/validation/supplier';
import { MachineCategory, SupplierType } from '@/server/entities';
import { isUniqueViolation } from '@/server/services/db-errors';
import { openTestDb } from '@/test/db';
import { dropWorkFixture, makeWorkFixture, type WorkFixture } from '@/test/work-fixture';
import {
  countOpenHiresAtSite,
  createHire,
  getDaySheet,
  getHire,
  listDaySheets,
  listHires,
  markHireReturned,
  setHireDay,
  setHireFinalTotal,
  siteHires,
  supplierHires,
  undoHireReturned,
  updateHire,
  voidHire,
} from './machine-hire.service';
import { hireChargeSql } from './machine-hire.sql';
import { deleteMachine } from './machine.service';
import { siteCosts } from './site-costs.service';
import { deleteSite } from './site.service';
import {
  createDelivery,
  createSupplier,
  deleteSupplier,
  getSupplier,
  listSupplierPayments,
  listSuppliers,
  recordSupplierPayment,
  supplierOwedTotals,
  unpaidBills,
  voidSupplierPayment,
} from './supplier.service';

const DAY = '2026-11-30';
const q = (over: Record<string, unknown> = {}) => ({
  pageIndex: 0,
  pageSize: 100,
  sorting: [],
  globalFilter: '',
  columnFilters: [],
  ...over,
});

let ds: DataSource;
let f: WorkFixture;
let typeId = '';
let machineId = '';
let categoryId = '';
const suppliers: string[] = [];
const materialIds: string[] = [];
let materialId = '';

beforeAll(async () => {
  ds = await openTestDb();
  f = await makeWorkFixture(ds);
  typeId = (await ds.getRepository(SupplierType).save({ name: `Hire ${f.tag}` })).id;
  categoryId = (await ds.getRepository(MachineCategory).save({ name: `Cat ${f.tag}` })).id;
  [{ id: machineId }] = (await ds.query(
    `INSERT INTO machines ("machineNo", name, "categoryId") VALUES ($1, 'Broken mixer', $2) RETURNING id`,
    [`M${f.tag}`, categoryId],
  )) as [{ id: string }];
  [{ id: materialId }] = (await ds.query(
    `INSERT INTO materials (name, unit) VALUES ($1, 'BAG') RETURNING id`,
    [`Mat ${f.tag}`],
  )) as [{ id: string }];
  materialIds.push(materialId);
});

afterAll(async () => {
  const l = (sql: string) => ds.query(sql, [suppliers]);
  await l(`DELETE FROM supplier_payments WHERE "supplierId" = ANY($1)`);
  await l(
    `DELETE FROM machine_hire_days WHERE "hireId" IN (SELECT id FROM machine_hires WHERE "supplierId" = ANY($1))`,
  );
  await l(`DELETE FROM machine_hires WHERE "supplierId" = ANY($1)`);
  await l(
    `DELETE FROM delivery_items WHERE "deliveryId" IN (SELECT id FROM deliveries WHERE "supplierId" = ANY($1))`,
  );
  await l(`DELETE FROM deliveries WHERE "supplierId" = ANY($1)`);
  await l(`DELETE FROM supplier_phones WHERE "supplierId" = ANY($1)`);
  await l(`DELETE FROM suppliers WHERE id = ANY($1)`);
  await ds.query(`DELETE FROM machines WHERE id = $1`, [machineId]);
  await ds.query(`DELETE FROM machine_categories WHERE id = $1`, [categoryId]);
  await ds.query(`DELETE FROM materials WHERE id = ANY($1)`, [materialIds]);
  await ds.query(`DELETE FROM supplier_types WHERE id = $1`, [typeId]);
  await dropWorkFixture(ds, f);
  await ds.destroy();
});

const admin = () => f.admin;
const sup1 = () => f.supervisor1.actor;

async function newSupplier(): Promise<string> {
  const { id } = await createSupplier(
    ds,
    supplierSchema.parse({
      name: `Rentals ${f.tag} ${suppliers.length}`,
      typeId,
      ownerName: 'Owner',
      phones: [{ number: '077 123 4567', label: 'MOBILE', isPrimary: true }],
      province: 'Central',
      district: 'Kandy',
      city: 'Kandy',
      status: 'ACTIVE',
    }),
    admin(),
  );
  suppliers.push(id);
  return id;
}

const hireInput = (supplierId: string, over: Record<string, unknown> = {}) =>
  hireSchema.parse({
    supplierId,
    siteId: f.siteA1,
    replacesMachineId: '',
    machineDescription: 'Excavator 20 ton',
    fromDate: '2026-11-20',
    rateType: 'PER_DAY',
    rate: '2500',
    totalOverride: '',
    billNo: '',
    billFileId: '',
    notes: '',
    ...over,
  });

async function newHire(over: Record<string, unknown> = {}) {
  const supplierId = (over.supplierId as string | undefined) ?? (await newSupplier());
  const { id, hireNo } = await createHire(ds, hireInput(supplierId, over), admin());
  return { id, hireNo, supplierId };
}

const tick = (hireId: string, date: string, actor = admin(), over: Record<string, unknown> = {}) =>
  setHireDay(
    ds,
    hireDaySchema.parse({ hireId, date, worked: true, hours: '', note: '', ...over }),
    actor,
    DAY,
  );
const untick = (hireId: string, date: string, actor = admin()) =>
  setHireDay(ds, hireDaySchema.parse({ hireId, date, worked: false }), actor, DAY);

const charge = async (id: string) => (await getHire(ds, id, DAY))!.charge;
const owed = async (supplierId: string) => (await getSupplier(ds, supplierId, DAY))!.owed;

async function pay(
  supplierId: string,
  amount: string,
  rows: { hireId?: string; deliveryId?: string; amount: string }[],
) {
  return recordSupplierPayment(
    ds,
    supplierPaymentSchema.parse({
      supplierId,
      paymentDate: '2026-11-30',
      amount,
      method: 'CASH',
      referenceNo: '',
      notes: '',
      allocations: rows,
    }),
    admin(),
  );
}

async function paymentIds(supplierId: string): Promise<string[]> {
  return (
    (await ds.query(
      `SELECT id FROM supplier_payments WHERE "supplierId" = $1 ORDER BY "paymentNo"`,
      [supplierId],
    )) as { id: string }[]
  ).map((r) => r.id);
}

const err = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: unknown) => e as { message: string; fieldErrors?: Record<string, string[]> },
  );

describe('the charge rule in SQL equals the charge rule in TypeScript', () => {
  it('hireChargeSql equals hireCharge for every case in the grid', async () => {
    const supplierId = await newSupplier();
    const rates = ['1.00', '0.15', '2500.00', '90000.00', '100000.00'];
    const starts = ['2026-11-01', '2026-11-30', '2026-12-05'];
    const returns = [null, '2026-11-10', '2026-11-30'];
    const overrides = [null, '81234.50'];
    const dayCounts = [0, 3];
    let n = 0;
    const cases: { id: string; terms: Parameters<typeof hireCharge>[0] }[] = [];
    for (const rateType of HIRE_RATE_TYPES as readonly HireRateType[])
      for (const rate of rates)
        for (const fromDate of starts)
          for (const returnedOn of returns) {
            if (returnedOn && returnedOn < fromDate) continue;
            for (const totalOverride of overrides) {
              if (totalOverride && rateType !== 'PER_MONTH') continue;
              for (const daysTicked of rateType === 'PER_DAY' ? dayCounts : [0]) {
                const [{ id }] = (await ds.query(
                  `INSERT INTO machine_hires ("hireNo", "supplierId", "siteId", "machineDescription", "fromDate",
                      "returnedOn", "rateType", rate, "totalOverride")
                   VALUES ($1, $2, $3, 'Grid', $4, $5, $6, $7, $8) RETURNING id`,
                  [
                    `G${f.tag}${n++}`.slice(0, 20),
                    supplierId,
                    f.siteA1,
                    fromDate,
                    returnedOn,
                    rateType,
                    rate,
                    totalOverride,
                  ],
                )) as [{ id: string }];
                for (let d = 0; d < daysTicked; d++)
                  await ds.query(
                    `INSERT INTO machine_hire_days ("hireId", date) VALUES ($1, $2::date + $3::int)`,
                    [id, fromDate, d],
                  );
                cases.push({
                  id,
                  terms: { rateType, rate, fromDate, returnedOn, totalOverride, daysTicked },
                });
              }
            }
          }
    expect(cases.length).toBeGreaterThan(100);
    const rows = (await ds.query(
      `SELECT h.id, (${hireChargeSql('h', DAY)})::text AS charge FROM machine_hires h WHERE h.id = ANY($1)`,
      [cases.map((c) => c.id)],
    )) as { id: string; charge: string }[];
    const sql = new Map(rows.map((r) => [r.id, money(new Decimal(r.charge))]));
    for (const c of cases)
      expect(sql.get(c.id), JSON.stringify(c.terms)).toBe(hireCharge(c.terms, DAY));
  });
});

describe('recording a hire', () => {
  it('records HIRE-.....; refuses inactive supplier, cancelled site, duplicate bill no.; allows labour-only site and a future start', async () => {
    const supplierId = await newSupplier();
    const { hireNo, id } = await createHire(ds, hireInput(supplierId, { billNo: 'B-77' }), admin());
    expect(hireNo).toMatch(/^HIRE-\d{5}$/);
    expect(await charge(id)).toBe('0.00');

    // Same bill number again (also with other letters), then against a delivery's bill number.
    await expect(
      createHire(ds, hireInput(supplierId, { billNo: 'b-77' }), admin()),
    ).rejects.toMatchObject({
      fieldErrors: { billNo: [t.machineHires.errors.billNoUsed(hireNo)] },
    });
    const { deliveryNo } = await ds.query(`SELECT 1`).then(async () => {
      const { id: did } = await createDelivery(
        ds,
        deliverySchema.parse({
          supplierId,
          siteId: f.siteA1,
          driverId: null,
          deliveryDate: '2026-11-10',
          billNo: 'D-1',
          billFileId: null,
          items: [{ materialId, quantity: '1', unitPrice: '1000' }],
        }),
        admin(),
      );
      const [r] = (await ds.query(`SELECT "deliveryNo" FROM deliveries WHERE id = $1`, [did])) as {
        deliveryNo: string;
      }[];
      return r!;
    });
    await expect(
      createHire(ds, hireInput(supplierId, { billNo: 'd-1' }), admin()),
    ).rejects.toMatchObject({
      fieldErrors: { billNo: [t.machineHires.errors.billNoUsed(deliveryNo)] },
    });
    // And a delivery refuses a hire's bill number.
    await expect(
      createDelivery(
        ds,
        deliverySchema.parse({
          supplierId,
          siteId: f.siteA1,
          driverId: null,
          deliveryDate: '2026-11-11',
          billNo: 'B-77',
          billFileId: null,
          items: [{ materialId, quantity: '1', unitPrice: '1000' }],
        }),
        admin(),
      ),
    ).rejects.toMatchObject({ fieldErrors: { billNo: [t.suppliers.errors.billNoUsed(hireNo)] } });

    await ds.query(`UPDATE suppliers SET status = 'INACTIVE' WHERE id = $1`, [supplierId]);
    await expect(createHire(ds, hireInput(supplierId), admin())).rejects.toMatchObject({
      fieldErrors: { supplierId: [t.machineHires.errors.supplierInactive] },
    });
    await ds.query(`UPDATE suppliers SET status = 'ACTIVE' WHERE id = $1`, [supplierId]);

    await ds.query(`UPDATE sites SET status = 'CANCELLED' WHERE id = $1`, [f.siteB]);
    await expect(
      createHire(ds, hireInput(supplierId, { siteId: f.siteB }), admin()),
    ).rejects.toMatchObject({
      fieldErrors: { siteId: [t.machineHires.errors.siteCancelled] },
    });
    await ds.query(`UPDATE sites SET status = 'IN_PROGRESS' WHERE id = $1`, [f.siteB]);

    await ds.query(
      `UPDATE contract_types SET "includesMaterials" = false WHERE id = (SELECT "contractTypeId" FROM sites WHERE id = $1)`,
      [f.siteA2],
    );
    const labourOnly = await createHire(
      ds,
      hireInput(supplierId, { siteId: f.siteA2, fromDate: '2027-02-01' }),
      admin(),
    );
    expect((await getHire(ds, labourOnly.id, DAY))!.charge).toBe('0.00');
    await ds.query(
      `UPDATE contract_types SET "includesMaterials" = true WHERE id = (SELECT "contractTypeId" FROM sites WHERE id = $1)`,
      [f.siteA2],
    );
  });
});

describe('the day sheet', () => {
  it('ticking the same day twice keeps one row (unique index)', async () => {
    const { id } = await newHire();
    await tick(id, '2026-11-25');
    await tick(id, '2026-11-25', admin(), { hours: '6' });
    const rows = (await ds.query(
      `SELECT hours::text AS hours FROM machine_hire_days WHERE "hireId" = $1 AND "deletedAt" IS NULL`,
      [id],
    )) as { hours: string }[];
    expect(rows).toEqual([{ hours: '6.0' }]);
    const dup = await err(
      ds.query(`INSERT INTO machine_hire_days ("hireId", date) VALUES ($1, '2026-11-25')`, [id]),
    );
    expect(isUniqueViolation(dup)).toBe(true);
    // Unticking and ticking again is a new row; the old one stays soft-deleted.
    await untick(id, '2026-11-25');
    await tick(id, '2026-11-25');
    expect((await getHire(ds, id, DAY))!.days).toHaveLength(1);
  });

  it('refuses a day before the start, after Returned, in the future; Returned before the last ticked day refused', async () => {
    const { id } = await newHire();
    const field = (e: { fieldErrors?: Record<string, string[]> } | null) =>
      e?.fieldErrors?.date?.[0];
    expect(field(await err(tick(id, '2026-11-19')))).toBe(t.machineHires.errors.dayBeforeStart);
    expect(field(await err(tick(id, '2026-12-01')))).toBe(t.machineHires.errors.dayFuture);
    await tick(id, '2026-11-24');
    await tick(id, '2026-11-26');
    expect(
      (
        await err(
          markHireReturned(
            ds,
            returnedSchema.parse({ id, returnedOn: '2026-11-25' }),
            admin(),
            DAY,
          ),
        )
      )?.fieldErrors?.returnedOn?.[0],
    ).toBe(t.machineHires.errors.returnedBeforeLastDay('26/11/2026'));
    expect(
      (
        await err(
          markHireReturned(
            ds,
            returnedSchema.parse({ id, returnedOn: '2026-12-01' }),
            admin(),
            DAY,
          ),
        )
      )?.fieldErrors?.returnedOn?.[0],
    ).toBe(t.machineHires.errors.returnedFuture);
    await markHireReturned(
      ds,
      returnedSchema.parse({ id, returnedOn: '2026-11-27' }),
      admin(),
      DAY,
    );
    expect(field(await err(tick(id, '2026-11-28')))).toBe(t.machineHires.errors.dayAfterReturned);
    await tick(id, '2026-11-27');
    await expect(
      markHireReturned(ds, returnedSchema.parse({ id, returnedOn: '2026-11-28' }), admin(), DAY),
    ).rejects.toThrow(t.machineHires.errors.alreadyReturned);
    await undoHireReturned(ds, id, admin());
    await tick(id, '2026-11-28');
    expect((await getHire(ds, id, DAY))!.returnedOn).toBeNull();
  });

  it('owed and site cost grow by the rate with each ticked day; untick takes it back', async () => {
    const { id, supplierId } = await newHire();
    const site = async () => (await siteCosts(ds, [f.siteA1], DAY)).get(f.siteA1)!;
    const base = (await site()).machineHire;
    const totalBase = (await supplierOwedTotals(ds, DAY)).owed;
    expect(await owed(supplierId)).toBe('0.00');
    await tick(id, '2026-11-24');
    await tick(id, '2026-11-25');
    expect(await charge(id)).toBe('5000.00');
    expect(await owed(supplierId)).toBe('5000.00');
    expect(money(new Decimal((await site()).machineHire).minus(base))).toBe('5000.00');
    expect(money(new Decimal((await supplierOwedTotals(ds, DAY)).owed).minus(totalBase))).toBe(
      '5000.00',
    );
    await untick(id, '2026-11-24');
    expect(await owed(supplierId)).toBe('2500.00');
    expect((await site()).machineHire).toBe(money(new Decimal(base).plus('2500')));
  });
});

describe('per month and fixed', () => {
  it('per month owed at a fixed today = days on site ÷ 30 × rate; stops at Returned', async () => {
    const { id, supplierId } = await newHire({
      rateType: 'PER_MONTH',
      rate: '90000',
      fromDate: '2026-11-01',
    });
    expect(await charge(id)).toBe('90000.00'); // 30 days to the 30th
    expect(await owed(supplierId)).toBe('90000.00');
    await markHireReturned(
      ds,
      returnedSchema.parse({ id, returnedOn: '2026-11-10' }),
      admin(),
      DAY,
    );
    expect(await charge(id)).toBe('30000.00');
    expect(await owed(supplierId)).toBe('30000.00');
    const row = (await listHires(ds, q(), DAY)).rows.find((r) => r.id === id)!;
    expect(row).toMatchObject({ daysUsed: 10, charge: '30000.00', owed: '30000.00' });
  });

  it('a fixed hire with a future start is 0 now', async () => {
    const { id } = await newHire({ rateType: 'FIXED', rate: '45000', fromDate: '2026-12-05' });
    expect(await charge(id)).toBe('0.00');
    await updateHire(
      ds,
      updateHireSchema.parse({
        ...hireInput(await supplierOf(id), {
          rateType: 'FIXED',
          rate: '46000',
          fromDate: '2026-11-30',
        }),
        id,
      }),
      admin(),
    );
    expect(await charge(id)).toBe('46000.00');
  });
});

async function supplierOf(hireId: string): Promise<string> {
  const [r] = (await ds.query(`SELECT "supplierId" FROM machine_hires WHERE id = $1`, [
    hireId,
  ])) as { supplierId: string }[];
  return r!.supplierId;
}

async function supplierWithDeliveryAndHire() {
  const { id: hireId, supplierId } = await newHire();
  const { id: deliveryId } = await createDelivery(
    ds,
    deliverySchema.parse({
      supplierId,
      siteId: f.siteA1,
      driverId: null,
      deliveryDate: '2026-11-10',
      billFileId: null,
      items: [{ materialId, quantity: '1', unitPrice: '10000' }],
    }),
    admin(),
  );
  for (const d of ['2026-11-24', '2026-11-25', '2026-11-26']) await tick(hireId, d);
  return { hireId, supplierId, deliveryId };
}

describe('paying deliveries and hires together', () => {
  it('lists the delivery and the hire, oldest first; one payment split over both saves two allocations summing to the payment', async () => {
    const { hireId, supplierId, deliveryId } = await supplierWithDeliveryAndHire();
    const open = await unpaidBills(ds, supplierId, DAY);
    expect(open.map((b) => [b.kind, b.id, b.balance])).toEqual([
      ['DELIVERY', deliveryId, '10000.00'],
      ['HIRE', hireId, '7500.00'],
    ]);
    const parts = allocateOldestFirst(
      '12000',
      open.map((b) => b.balance),
    );
    expect(parts).toEqual(['10000.00', '2000.00']);
    const { paymentNo } = await pay(supplierId, '12000', [
      { deliveryId, amount: parts[0]! },
      { hireId, amount: parts[1]! },
    ]);
    const rows = (await ds.query(
      `SELECT a."deliveryId", a."hireId", a.amount::text AS amount
         FROM supplier_payment_allocations a JOIN supplier_payments p ON p.id = a."paymentId"
        WHERE p."paymentNo" = $1 ORDER BY a.amount DESC`,
      [paymentNo],
    )) as { deliveryId: string | null; hireId: string | null; amount: string }[];
    expect(rows).toEqual([
      { deliveryId, hireId: null, amount: '10000.00' },
      { deliveryId: null, hireId, amount: '2000.00' },
    ]);
    expect(await owed(supplierId)).toBe('5500.00');
    const list = await listSupplierPayments(ds, supplierId);
    expect(list[0]!.bills.split(', ').sort()).toEqual(
      [
        (await getHire(ds, hireId, DAY))!.hireNo,
        (await ds.query(`SELECT "deliveryNo" FROM deliveries WHERE id = $1`, [deliveryId]))[0]
          .deliveryNo,
      ].sort(),
    );
  });

  it('refuses paying more than the hire’s balance so far, on that row', async () => {
    const { hireId, supplierId, deliveryId } = await supplierWithDeliveryAndHire();
    await expect(
      pay(supplierId, '7501', [
        { deliveryId, amount: '0' },
        { hireId, amount: '7501' },
      ]),
    ).rejects.toMatchObject({
      fieldErrors: { 'allocations.1.amount': [t.suppliers.errors.moreThanBill('Rs 7,500.00')] },
    });
    expect(await listSupplierPayments(ds, supplierId)).toHaveLength(0);
  });

  it('owed never goes below zero after paying everything; paying the hire in full works', async () => {
    const { hireId, supplierId, deliveryId } = await supplierWithDeliveryAndHire();
    await pay(supplierId, '17500', [
      { deliveryId, amount: '10000' },
      { hireId, amount: '7500' },
    ]);
    expect(await owed(supplierId)).toBe('0.00');
    expect(await unpaidBills(ds, supplierId, DAY)).toEqual([]);
    expect((await getHire(ds, hireId, DAY))!).toMatchObject({ paid: '7500.00', owed: '0.00' });
  });
});

describe('days covered by payments are locked', () => {
  it('after paying 2 days, those days (and earlier dates) can’t be ticked or unticked; a later day can; voiding the payment unlocks', async () => {
    const { id, supplierId } = await newHire();
    for (const d of ['2026-11-24', '2026-11-25', '2026-11-26']) await tick(id, d);
    await pay(supplierId, '5000', [{ hireId: id, amount: '5000' }]);
    const sheet = (await getDaySheet(ds, admin(), id, DAY))!;
    expect(sheet.lockedThrough).toBe('2026-11-25');
    const locked = (e: { fieldErrors?: Record<string, string[]> } | null) =>
      e?.fieldErrors?.date?.[0];
    const message = t.machineHires.errors.dayLocked('25/11/2026');
    expect(locked(await err(untick(id, '2026-11-24')))).toBe(message);
    expect(locked(await err(untick(id, '2026-11-25', sup1())))).toBe(message);
    expect(locked(await err(tick(id, '2026-11-22')))).toBe(message); // an earlier, unticked date
    await untick(id, '2026-11-26');
    await tick(id, '2026-11-27');
    expect((await getHire(ds, id, DAY))!).toMatchObject({
      charge: '7500.00',
      paid: '5000.00',
      lockedThrough: '2026-11-25',
    });

    await voidSupplierPayment(
      ds,
      (await paymentIds(supplierId))[0]!,
      'Entered by mistake',
      admin(),
    );
    expect((await getHire(ds, id, DAY))!).toMatchObject({ paid: '0.00', lockedThrough: null });
    expect((await unpaidBills(ds, supplierId, DAY))[0]!.balance).toBe('7500.00');
    await untick(id, '2026-11-24');
  });
});

describe('editing and voiding a hire', () => {
  it('a hire can be edited while unpaid; after a payment the edit is refused; the final per-month total can’t go below paid', async () => {
    const { id, supplierId } = await newHire({
      rateType: 'PER_MONTH',
      rate: '90000',
      fromDate: '2026-11-01',
    });
    const edit = (over: Record<string, unknown>) =>
      updateHire(ds, updateHireSchema.parse({ ...hireInput(supplierId, over), id }), admin());
    await edit({ rateType: 'PER_MONTH', rate: '60000', fromDate: '2026-11-01' });
    expect(await charge(id)).toBe('60000.00');
    await pay(supplierId, '40000', [{ hireId: id, amount: '40000' }]);
    await expect(
      edit({ rateType: 'PER_MONTH', rate: '30000', fromDate: '2026-11-01' }),
    ).rejects.toThrow(t.machineHires.errors.editLocked);
    const total = (v: string) =>
      setHireFinalTotal(ds, finalTotalSchema.parse({ id, totalOverride: v }), admin());
    expect((await err(total('39999.99')))?.fieldErrors?.totalOverride).toEqual([
      t.machineHires.errors.belowPaid('Rs 40,000.00'),
    ]);
    await total('55000');
    expect(await charge(id)).toBe('55000.00');
    // Setting the total to exactly what is paid is allowed.
    await setHireFinalTotal(ds, finalTotalSchema.parse({ id, totalOverride: '40000' }), admin());
    await expect(
      setHireFinalTotal(
        ds,
        finalTotalSchema.parse({ id: (await newHire()).id, totalOverride: '10' }),
        admin(),
      ),
    ).rejects.toThrow(t.machineHires.errors.totalNotMonthly);
  });

  it('Returned cannot bring a per-month charge below what is paid', async () => {
    const { id, supplierId } = await newHire({
      rateType: 'PER_MONTH',
      rate: '90000',
      fromDate: '2026-11-01',
    });
    await pay(supplierId, '60000', [{ hireId: id, amount: '60000' }]);
    const e = await err(
      markHireReturned(ds, returnedSchema.parse({ id, returnedOn: '2026-11-05' }), admin(), DAY),
    );
    expect(e?.fieldErrors?.returnedOn).toEqual([t.machineHires.errors.belowPaid('Rs 60,000.00')]);
    expect((await getHire(ds, id, DAY))!).toMatchObject({
      returnedOn: null,
      charge: '90000.00',
      owed: '30000.00',
    });
    await markHireReturned(
      ds,
      returnedSchema.parse({ id, returnedOn: '2026-11-25' }),
      admin(),
      DAY,
    );
    expect((await getHire(ds, id, DAY))!.owed).toBe('15000.00');
  });

  it('refuses a start after the first ticked day and a rate type change while days are ticked', async () => {
    const { id, supplierId } = await newHire();
    await tick(id, '2026-11-24');
    const edit = (over: Record<string, unknown>) =>
      updateHire(ds, updateHireSchema.parse({ ...hireInput(supplierId, over), id }), admin());
    expect((await err(edit({ fromDate: '2026-11-25' })))?.fieldErrors?.fromDate).toEqual([
      t.machineHires.errors.startAfterFirstDay('24/11/2026'),
    ]);
    expect((await err(edit({ rateType: 'FIXED' })))?.fieldErrors?.rateType).toEqual([
      t.machineHires.errors.rateTypeHasDays,
    ]);
    await edit({ rate: '3000', fromDate: '2026-11-22' });
    expect(await charge(id)).toBe('3000.00');
  });

  it('void is refused with a recorded payment; after voiding the payment, the void works and owed, unpaid bills and site cost drop', async () => {
    const { id, supplierId } = await newHire();
    await tick(id, '2026-11-24');
    await pay(supplierId, '1000', [{ hireId: id, amount: '1000' }]);
    await expect(voidHire(ds, id, 'Wrong hire', admin())).rejects.toThrow(
      t.machineHires.errors.hasPayments,
    );
    const before = (await siteCosts(ds, [f.siteA1], DAY)).get(f.siteA1)!;
    await voidSupplierPayment(ds, (await paymentIds(supplierId))[0]!, 'Wrong', admin());
    await voidHire(ds, id, 'Wrong hire', admin());
    expect(await owed(supplierId)).toBe('0.00');
    expect(await unpaidBills(ds, supplierId, DAY)).toEqual([]);
    const after = (await siteCosts(ds, [f.siteA1], DAY)).get(f.siteA1)!;
    expect(money(new Decimal(before.machineHire).minus(after.machineHire))).toBe('2500.00');
    await expect(tick(id, '2026-11-25')).rejects.toThrow(t.machineHires.errors.alreadyVoided);
    expect((await getHire(ds, id, DAY))!).toMatchObject({
      status: 'VOIDED',
      charge: '0.00',
      owed: '0.00',
    });
    expect((await listHires(ds, q(), DAY)).rows.find((r) => r.id === id)!.charge).toBe('0.00');
  });
});

describe('supplier balances, site cash and deletes', () => {
  it('listSuppliers owed, the "owing" filter and the owed sort include hires', async () => {
    const { id, supplierId } = await newHire();
    await tick(id, '2026-11-24');
    const mine = (r: { rows: { id: string }[] }) => r.rows.map((x) => x.id);
    const owing = await listSuppliers(
      ds,
      q({ columnFilters: [{ id: 'owing', value: ['yes'] }], pageSize: 500 }),
      DAY,
    );
    expect(mine(owing)).toContain(supplierId);
    expect(owing.rows.find((r) => r.id === supplierId)).toMatchObject({
      billed: '2500.00',
      owed: '2500.00',
    });
    await pay(supplierId, '2500', [{ hireId: id, amount: '2500' }]);
    const none = await listSuppliers(
      ds,
      q({ columnFilters: [{ id: 'owing', value: ['yes'] }], pageSize: 500 }),
      DAY,
    );
    expect(mine(none)).not.toContain(supplierId);
    const sorted = await listSuppliers(
      ds,
      q({ sorting: [{ id: 'owed', desc: true }], pageSize: 500 }),
      DAY,
    );
    expect(sorted.rows.find((r) => r.id === supplierId)).toMatchObject({
      owed: '0.00',
      paid: '2500.00',
    });
  });

  it('paid out counts hire allocations of recorded payments only', async () => {
    const { id, supplierId } = await newHire({ siteId: f.siteA2 });
    const site = async () => (await siteCosts(ds, [f.siteA2], DAY)).get(f.siteA2)!;
    const base = await site();
    await tick(id, '2026-11-24');
    await tick(id, '2026-11-25');
    await pay(supplierId, '3000', [{ hireId: id, amount: '3000' }]);
    const paid = await site();
    expect(money(new Decimal(paid.paidOut).minus(base.paidOut))).toBe('3000.00');
    expect(money(new Decimal(paid.machineHire).minus(base.machineHire))).toBe('5000.00');
    await voidSupplierPayment(ds, (await paymentIds(supplierId))[0]!, 'Wrong', admin());
    expect((await site()).paidOut).toBe(base.paidOut);
  });

  it('delete is refused for a supplier, a site and a machine that only a hire holds', async () => {
    const supplierId = await newSupplier();
    await createHire(
      ds,
      hireInput(supplierId, { replacesMachineId: machineId, siteId: f.siteA2 }),
      admin(),
    );
    await expect(deleteSupplier(ds, supplierId, admin())).rejects.toThrow(
      t.suppliers.errors.hasHistory,
    );
    await expect(deleteMachine(ds, machineId, admin())).rejects.toThrow(
      t.machines.errors.replacedByHireCannotDelete,
    );
    await expect(deleteSite(ds, f.siteA2, admin())).rejects.toThrow();
    expect(await countOpenHiresAtSite(ds, f.siteA2)).toBeGreaterThan(0);
  });
});

describe('the supervisor', () => {
  it('can tick today on their own site, not on another site, not outside the 7 days; sees no amounts', async () => {
    const own = await newHire({ fromDate: '2026-11-01' });
    const other = await newHire({ siteId: f.siteA2, fromDate: '2026-11-01' });
    await tick(own.id, '2026-11-30', sup1());
    await tick(own.id, '2026-11-24', sup1());
    const outside = await err(tick(own.id, '2026-11-23', sup1()));
    expect(outside?.fieldErrors?.date?.[0]).toBe(t.machineHires.errors.dayOutsideWindow(7));
    await tick(own.id, '2026-11-23', admin());
    await expect(tick(other.id, '2026-11-30', sup1())).rejects.toThrow();
    expect(await getDaySheet(ds, sup1(), other.id, DAY).catch(() => 'refused')).toBe('refused');

    const sheet = (await getDaySheet(ds, sup1(), own.id, DAY))!;
    expect(sheet.money).toBeNull();
    expect(sheet.windowFrom).toBe('2026-11-24');
    expect(sheet.days.map((d) => d.date)).toEqual(['2026-11-23', '2026-11-24', '2026-11-30']);
    expect(JSON.stringify(sheet)).not.toMatch(/2500|rate|charge/i);
    expect((await listDaySheets(ds, sup1(), f.siteA1, DAY)).map((s) => s.hireId)).toContain(own.id);
    await expect(listDaySheets(ds, sup1(), f.siteA2, DAY)).rejects.toThrow();
    const adminSheet = (await getDaySheet(ds, admin(), own.id, DAY))!;
    expect(adminSheet.money).toMatchObject({ rate: '2500.00', charge: '7500.00' });
  });
});

describe('lists', () => {
  it('lists a supplier’s and a site’s hires with cost, paid and owed', async () => {
    const { id, supplierId } = await newHire();
    await tick(id, '2026-11-24');
    const sup = await supplierHires(ds, supplierId, DAY);
    expect(sup).toHaveLength(1);
    expect(sup[0]).toMatchObject({ charge: '2500.00', paid: '0.00', owed: '2500.00', daysUsed: 1 });
    expect((await siteHires(ds, f.siteA1, DAY)).some((h) => h.id === id)).toBe(true);
    const rented = await listHires(
      ds,
      q({ columnFilters: [{ id: 'supplierId', value: [supplierId] }] }),
      DAY,
    );
    expect(rented.total).toBe(1);
  });
});
