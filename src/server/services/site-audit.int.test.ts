/**
 * The site audit equals the site's own figures: money in, money out and the closing balance for
 * the whole project, wages split over sites, voids left out, ranges, still owed, who recorded
 * (test database only).
 */
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { cashFlow, totalsByKind, type AuditLine, type AuditPeriod } from '@/lib/site-audit';
import { wagePaidShare } from '@/lib/site-costs';
import { cmpMoney, subMoney, sumMoney } from '@/lib/site-money';
import { t } from '@/lib/strings/en';
import {
  createMachineSchema,
  maintenanceSchema,
  updateMachineSchema,
} from '@/lib/validation/machine';
import { hireSchema } from '@/lib/validation/machine-hire';
import { advanceSchema, createPayRunSchema, wagePaymentSchema } from '@/lib/validation/payroll';
import { paymentSchema } from '@/lib/validation/site';
import { expenseSchema, updateExpenseSchema } from '@/lib/validation/site-expense';
import { deliverySchema, supplierPaymentSchema, supplierSchema } from '@/lib/validation/supplier';
import { ExpenseType, MachineCategory, SupplierType } from '@/server/entities';
import { openTestDb } from '@/test/db';
import {
  addEmployee,
  dropWorkFixture,
  makeWorkFixture,
  markAttendance,
  type WorkFixture,
} from '@/test/work-fixture';
import { createHire } from './machine-hire.service';
import { addMaintenance, createMachine, updateMachine } from './machine.service';
import {
  cancelPayRun,
  createPayRun,
  giveAdvance,
  recordWagePayment,
  voidWagePayment,
} from './payroll.service';
import { siteAudit } from './site-audit.service';
import * as costsModule from './site-costs.service';
import { siteCosts } from './site-costs.service';
import { createExpense, updateExpense, voidExpense } from './site-expense.service';
import { recordPayment, voidPayment } from './site.service';
import {
  createDelivery,
  createSupplier,
  recordSupplierPayment,
  voidDelivery,
  voidSupplierPayment,
} from './supplier.service';

const W: AuditPeriod = { from: null, to: null };
let ds: DataSource;
let f: WorkFixture;
let supplierTypeId = '';
let categoryId = '';
let expenseTypeId = '';
let materialId = '';
let supplierId = '';
const machines: string[] = [];
let e1 = '';
const manager = () => f.manager.actor;

const lineOf = async (employeeId: string) =>
  (
    (await ds.query(`SELECT id FROM pay_run_lines WHERE "employeeId" = $1 AND NOT cancelled`, [
      employeeId,
    ])) as { id: string }[]
  )[0]!.id;
const idOf = async (table: string, col: string, v: string) =>
  ((await ds.query(`SELECT id FROM ${table} WHERE "${col}" = $1`, [v])) as { id: string }[])[0]!.id;

async function machine(over: Record<string, unknown>) {
  const { id } = await createMachine(
    ds,
    createMachineSchema.parse({
      name: `Roller ${f.tag} ${machines.length}`,
      categoryId,
      brand: '',
      model: '',
      serialNo: '',
      registrationNo: '',
      purchaseDate: '',
      purchasePrice: '',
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
      status: 'WORKING',
      locationType: 'STORE',
      siteId: '',
      startDate: '2026-11-01',
      ...over,
    }),
    manager(),
  );
  machines.push(id);
  return id;
}

beforeAll(async () => {
  ds = await openTestDb();
  f = await makeWorkFixture(ds);
  supplierTypeId = (await ds.getRepository(SupplierType).save({ name: `ST ${f.tag}` })).id;
  categoryId = (await ds.getRepository(MachineCategory).save({ name: `Cat ${f.tag}` })).id;
  expenseTypeId = (await ds.getRepository(ExpenseType).save({ name: `Fuel ${f.tag}` })).id;
  [{ id: materialId }] = (await ds.query(
    `INSERT INTO materials (name, unit) VALUES ($1, 'BAG') RETURNING id`,
    [`Mat ${f.tag}`],
  )) as [{ id: string }];
  supplierId = (
    await createSupplier(
      ds,
      supplierSchema.parse({
        name: `Supplier ${f.tag}`,
        typeId: supplierTypeId,
        ownerName: 'Owner',
        phones: [{ number: '077 123 4567', label: 'MOBILE', isPrimary: true }],
        province: 'Central',
        district: 'Kandy',
        city: 'Kandy',
        status: 'ACTIVE',
      }),
      manager(),
    )
  ).id;

  // ---- Client payments on A1: cash, bank transfer, cheque, and one voided ----
  const pay = (over: Record<string, unknown>) =>
    recordPayment(
      ds,
      {
        ...paymentSchema.parse({
          siteId: f.siteA1,
          target: '',
          paymentDate: '2026-11-01',
          amount: '100000',
          method: 'CASH',
          referenceNo: '',
          chequeNo: '',
          chequeBank: '',
          chequeDate: '',
          slipFileId: '',
          notes: '',
          ...over,
        }),
      },
      manager(),
    );
  await pay({ target: `stage:${f.stageAdvance}` });
  await pay({
    paymentDate: '2026-11-05',
    amount: '50000',
    method: 'BANK_TRANSFER',
    referenceNo: 'TT-77',
  });
  await pay({
    paymentDate: '2026-11-15',
    amount: '30000.50',
    method: 'CHEQUE',
    chequeNo: '000123',
    chequeBank: 'Test Bank',
    chequeDate: '2026-11-14',
  });
  const voided = await pay({ paymentDate: '2026-11-06', amount: '10000' });
  await voidPayment(ds, voided.id, 'Entered twice', manager());

  // ---- Wages: one worker on A1 and A2, an advance, 3 payments (one voided) ----
  e1 = await addEmployee(ds, f, 'Kamal');
  await giveAdvance(
    ds,
    advanceSchema.parse({
      employeeId: e1,
      date: '2026-10-28',
      amount: '900',
      method: 'CASH',
      referenceNo: '',
      notes: '',
    }),
    manager(),
  );
  // On A1 until 3 November, then on A2 (a worker is on one site at a time).
  await ds.query(
    `INSERT INTO site_assignments ("employeeId", "siteId", "startDate", "endDate")
     VALUES ($1, $2, '2026-01-01', '2026-11-03'), ($1, $3, '2026-11-04', NULL)`,
    [e1, f.siteA1, f.siteA2],
  );
  for (const d of ['2026-11-02', '2026-11-03'])
    await markAttendance(ds, e1, f.siteA1, d, 'PRESENT');
  await markAttendance(ds, e1, f.siteA2, '2026-11-04', 'PRESENT');
  await createPayRun(
    ds,
    createPayRunSchema.parse({
      periodFrom: '2026-11-01',
      periodTo: '2026-11-07',
      employeeIds: [e1],
      notes: '',
    }),
    manager(),
  );
  const line1 = await lineOf(e1);
  const wp = (amount: string, date: string) =>
    recordWagePayment(
      ds,
      wagePaymentSchema.parse({
        lineId: line1,
        paymentDate: date,
        amount,
        method: 'CASH',
        referenceNo: '',
        notes: '',
      }),
      manager(),
    );
  // Three payments of 100.00 on a two-thirds share: rounding each on its own gives 66.67 three
  // times (200.01), the running total gives 200.00. Only the running total adds up to the site's figure.
  await wp('100', '2026-11-08');
  await wp('100', '2026-11-10');
  await wp('100', '2026-11-11');
  await wp('4700', '2026-11-12');
  const third = await wp('1000', '2026-11-13');
  await voidWagePayment(
    ds,
    await idOf('wage_payments', 'paymentNo', third.paymentNo),
    'Wrong person',
    manager(),
  );

  // Attendance not yet in a pay run: the estimate
  const e2 = await addEmployee(ds, f, 'Nimal');
  await markAttendance(ds, e2, f.siteA1, '2026-11-20', 'PRESENT');

  // A cancelled pay run with a line on A1
  const e3 = await addEmployee(ds, f, 'Ruwan');
  await markAttendance(ds, e3, f.siteA1, '2026-11-10', 'PRESENT');
  const run = await createPayRun(
    ds,
    createPayRunSchema.parse({
      periodFrom: '2026-11-08',
      periodTo: '2026-11-14',
      employeeIds: [e3],
      notes: '',
    }),
    manager(),
  );
  await cancelPayRun(ds, run.id, 'Wrong dates', manager());

  // ---- Supplier: a delivery paid in part, a second delivery voided, a hire paid twice (one voided) ----
  const delivery = (over: Record<string, unknown>) =>
    createDelivery(
      ds,
      deliverySchema.parse({
        supplierId,
        siteId: f.siteA1,
        driverId: null,
        deliveryDate: '2026-11-10',
        billNo: '',
        billFileId: null,
        transportCharge: '500',
        items: [{ materialId, quantity: '2', unitPrice: '5000' }],
        ...over,
      }),
      manager(),
    );
  const d1 = await delivery({});
  const d2 = await delivery({ deliveryDate: '2026-11-11' });
  await voidDelivery(ds, d2.id, 'Not delivered', manager());
  const { id: hireId } = await createHire(
    ds,
    hireSchema.parse({
      supplierId,
      siteId: f.siteA1,
      replacesMachineId: '',
      machineDescription: 'Excavator',
      fromDate: '2026-11-10',
      rateType: 'FIXED',
      rate: '20000',
      totalOverride: '',
      billNo: '',
      billFileId: '',
      notes: '',
    }),
    manager(),
  );
  const sp = (
    amount: string,
    date: string,
    rows: { deliveryId?: string; hireId?: string; amount: string }[],
  ) =>
    recordSupplierPayment(
      ds,
      supplierPaymentSchema.parse({
        supplierId,
        paymentDate: date,
        amount,
        method: 'CASH',
        referenceNo: '',
        notes: '',
        allocations: rows,
      }),
      manager(),
    );
  await sp('4000', '2026-11-12', [{ deliveryId: d1.id, amount: '4000' }]);
  await sp('5000', '2026-11-13', [{ hireId, amount: '5000' }]);
  const second = await sp('1000', '2026-11-14', [{ hireId, amount: '1000' }]);
  await voidSupplierPayment(
    ds,
    await idOf('supplier_payments', 'paymentNo', second.paymentNo),
    'Wrong supplier',
    manager(),
  );

  // ---- Repair, machine purchase (with and without a date), a price change ----
  const m1 = await machine({ locationType: 'SITE', siteId: f.siteA1 });
  await addMaintenance(
    ds,
    maintenanceSchema.parse({
      machineId: m1,
      siteId: f.siteA1,
      date: '2026-11-14',
      type: 'REPAIR',
      description: 'New belt',
      cost: '8000',
    }),
    manager(),
  );
  await machine({
    purchaseDate: '2026-11-12',
    startDate: '2026-11-12',
    purchasePrice: '500000',
    chargeToSite: true,
    chargeSiteId: f.siteA1,
  });
  const m3 = await machine({ purchasePrice: '100000', chargeToSite: true, chargeSiteId: f.siteA1 });
  await updateMachine(
    ds,
    m3,
    updateMachineSchema.parse({
      id: m3,
      name: `Roller ${f.tag} 2`,
      categoryId,
      brand: '',
      model: '',
      serialNo: '',
      registrationNo: '',
      purchaseDate: '',
      purchasePrice: '90000',
      purchasedFrom: '',
      purchaseLocation: '',
      warrantyUntil: '',
      meterUnit: 'NONE',
      meterReading: '',
      conditionNotes: '',
      photoFileIds: [],
      notes: '',
      chargeToSite: true,
      chargeSiteId: f.siteA1,
    }),
    manager(),
  );

  // ---- Expenses: two recorded (one edited), one voided ----
  const ex = (over: Record<string, unknown>) =>
    createExpense(
      ds,
      expenseSchema.parse({
        siteId: f.siteA1,
        typeId: expenseTypeId,
        date: '2026-11-08',
        amount: '5000',
        method: 'CASH',
        referenceNo: '',
        notes: 'Diesel',
        billFileId: '',
        ...over,
      }),
      f.admin,
    );
  const x1 = await ex({});
  await ex({
    date: '2026-11-12',
    amount: '1200.50',
    method: 'BANK_TRANSFER',
    referenceNo: 'TT-9',
    notes: '',
  });
  const x3 = await ex({ date: '2026-11-13', amount: '777' });
  await voidExpense(ds, x3.id, 'Wrong site', f.admin);
  await updateExpense(
    ds,
    updateExpenseSchema.parse({
      id: x1.id,
      typeId: expenseTypeId,
      date: '2026-11-08',
      amount: '5500',
      method: 'CASH',
      referenceNo: '',
      notes: 'Diesel',
      billFileId: '',
    }),
    f.admin,
  );
});

afterAll(async () => {
  const sites = [f.siteA1, f.siteA2, f.siteB];
  const q = (sql: string, list: string[]) => ds.query(sql, [list]);
  await q(`DELETE FROM site_expenses WHERE "siteId" = ANY($1)`, sites);
  await q(`DELETE FROM wage_payments WHERE "employeeId" = ANY($1)`, f.employeeIds);
  await q(`DELETE FROM pay_run_line_sites WHERE "siteId" = ANY($1)`, sites);
  await q(`DELETE FROM pay_run_lines WHERE "employeeId" = ANY($1)`, f.employeeIds);
  await ds.query(`DELETE FROM pay_runs WHERE id NOT IN (SELECT "payRunId" FROM pay_run_lines)`);
  await q(`DELETE FROM employee_advances WHERE "employeeId" = ANY($1)`, f.employeeIds);
  await q(`DELETE FROM supplier_payments WHERE "supplierId" = ANY($1)`, [supplierId]);
  await q(
    `DELETE FROM machine_hire_days WHERE "hireId" IN (SELECT id FROM machine_hires WHERE "supplierId" = ANY($1))`,
    [supplierId],
  );
  await q(`DELETE FROM machine_hires WHERE "supplierId" = ANY($1)`, [supplierId]);
  await q(
    `DELETE FROM delivery_items WHERE "deliveryId" IN (SELECT id FROM deliveries WHERE "supplierId" = ANY($1))`,
    [supplierId],
  );
  await q(`DELETE FROM deliveries WHERE "supplierId" = ANY($1)`, [supplierId]);
  await q(`DELETE FROM supplier_phones WHERE "supplierId" = ANY($1)`, [supplierId]);
  await q(`DELETE FROM suppliers WHERE id = ANY($1)`, [supplierId]);
  await q(`DELETE FROM machine_maintenance WHERE "machineId" = ANY($1)`, machines);
  await q(`DELETE FROM machine_status_events WHERE "machineId" = ANY($1)`, machines);
  await q(`DELETE FROM machine_movements WHERE "machineId" = ANY($1)`, machines);
  await q(`DELETE FROM machines WHERE id = ANY($1)`, machines);
  await ds.query(`DELETE FROM machine_categories WHERE id = $1`, [categoryId]);
  await ds.query(`DELETE FROM materials WHERE id = $1`, [materialId]);
  await ds.query(`DELETE FROM supplier_types WHERE id = $1`, [supplierTypeId]);
  await ds.query(`DELETE FROM expense_types WHERE id = $1`, [expenseTypeId]);
  await ds.query(
    `DELETE FROM audit_logs WHERE "userId" = $1 OR "userName" = ANY($2) OR "entityType" IN ('SiteExpense', 'Machine', 'MachineHire', 'Supplier', 'SupplierPayment', 'Delivery', 'PayRun', 'WagePayment', 'EmployeeAdvance', 'ClientPayment')`,
    [f.admin.id, [f.manager.actor.fullName]],
  );
  await dropWorkFixture(ds, f);
  await ds.destroy();
});

const of = (siteId: string, period = W) => siteAudit(ds, siteId, period, 'Tester');
const costsOf = async (id: string) => (await siteCosts(ds, [id])).get(id)!;
const sumKind = (l: AuditLine[], kinds: string[]) =>
  sumMoney(l.filter((x) => kinds.includes(x.kind)).map((x) => x.amount));

describe('the audit equals the site', () => {
  it('whole project: in = received, out = paidOut, closing = cash; out by kind = the fixture amounts', async () => {
    const a = await of(f.siteA1);
    const c = await costsOf(f.siteA1);
    expect(a.flow.opening).toBe('0.00');
    expect(a.flow.totalIn).toBe(c.received);
    expect(a.flow.totalOut).toBe(c.paidOut);
    expect(a.flow.closing).toBe(c.cash);
    expect(a.flow.rows.at(-1)!.balance).toBe(c.cash);
    expect(a.totals.in).toBe('180000.50');
    expect(a.totals.byKind.EXPENSE).toBe(c.expenses);
    expect(a.totals.byKind.EXPENSE).toBe('6700.50');
    expect(a.totals.byKind.REPAIR).toBe(c.repairs);
    expect(a.totals.byKind.REPAIR).toBe('8000.00');
    expect(a.totals.byKind.MACHINE_PURCHASE).toBe(c.machinePurchase);
    expect(a.totals.byKind.MACHINE_PURCHASE).toBe('590000.00');
    expect(a.totals.byKind.SUPPLIER_DELIVERY).toBe('4000.00');
    expect(a.totals.byKind.SUPPLIER_HIRE).toBe('5000.00');
    const wages = sumKind(a.allLines, ['WAGES', 'WAGES_ADVANCE']);
    expect(wages).toBe(wagePaidShare('5000', '900', '6000', '9000'));
    expect(sumMoney([wages, '4000', '5000', c.repairs, c.machinePurchase, c.expenses])).toBe(
      c.paidOut,
    );
    expect(a.totals.out).toBe(c.paidOut);
    expect(a.costs).toEqual(c);
  });

  it('the other site shows the rest of the same wages: A1 + A2 = paid + advance, nothing counted twice', async () => {
    const a1 = await of(f.siteA1);
    const a2 = await of(f.siteA2);
    const w = (a: typeof a1) => sumKind(a.allLines, ['WAGES', 'WAGES_ADVANCE']);
    expect(w(a1)).toBe(wagePaidShare('5000', '900', '6000', '9000'));
    expect(w(a2)).toBe(wagePaidShare('5000', '900', '3000', '9000'));
    expect(sumMoney([w(a1), w(a2)])).toBe('5900.00');
    const c2 = await costsOf(f.siteA2);
    expect(a2.flow.closing).toBe(c2.cash);
    // each payment line of A1 is the share of that payment
    const pays = a1.allLines.filter((l) => l.kind === 'WAGES');
    expect(pays.map((l) => l.date)).toEqual([
      '2026-11-08',
      '2026-11-10',
      '2026-11-11',
      '2026-11-12',
    ]);
    expect(pays.map((l) => l.amount)).toEqual(['66.67', '66.66', '66.67', '3133.33']);
    expect(sumMoney(pays.map((l) => l.amount))).toBe('3333.33');
    // Rounding each payment on its own would drift by a cent from the site's figure.
    expect(
      sumMoney(['100', '100', '100', '4700'].map((p) => wagePaidShare(p, '0', '6000', '9000'))),
    ).not.toBe('3333.33');
    const advance = a1.allLines.find((l) => l.kind === 'WAGES_ADVANCE')!;
    expect(advance.date).toBe('2026-11-07');
    expect(advance.amount).toBe('600.00');
  });
});

describe('voids and corrections', () => {
  it('voided client, wage and supplier payments, expense, delivery and cancelled run: only in the voided section, with who/when/why; totals unchanged', async () => {
    const a = await of(f.siteA1);
    const what = a.voided.map((v) => v.what);
    const V = t.siteAudit.pdf.voided;
    expect(what).toEqual(
      expect.arrayContaining([
        V.clientPaymentVoided,
        V.paymentVoided,
        V.supplierPaymentVoided,
        V.expenseVoided,
        V.deliveryVoided,
        V.payRunCancelled,
      ]),
    );
    const byReason = (r: string) => a.voided.find((v) => v.reason === r)!;
    expect(byReason('Entered twice')).toMatchObject({ voidedBy: 'Int mgr', amount: '10000.00' });
    expect(byReason('Wrong person').amountNote).toContain('Rs 666.67');
    expect(byReason('Wrong site')).toMatchObject({ voidedBy: 'Int Admin', amount: '777.00' });
    expect(byReason('Wrong supplier').amount).toBe('1000.00');
    expect(byReason('Wrong dates').voidedBy).toBe('Int mgr');
    expect(byReason('Wrong dates').voidedAt).toMatch(/\d{2}\/\d{2}\/\d{4}/);
    // none of them is cash
    const refs = a.allLines.map((l) => l.ref);
    for (const v of a.voided) if (v.what !== V.payRunCancelled) expect(refs).not.toContain(v.ref);
    expect(a.flow.closing).toBe((await costsOf(f.siteA1)).cash);
  });

  it('an expense edit and a purchase price change are listed as corrections', async () => {
    const a = await of(f.siteA1);
    const V = t.siteAudit.pdf.voided;
    const edit = a.corrections.find((c) => c.what === V.expenseChanged)!;
    expect(edit.change).toContain('amount: Rs 5,000.00 → Rs 5,500.00');
    expect(edit.by).toBe('Int Admin');
    const price = a.corrections.find(
      (c) => c.what === V.purchaseChange && c.change.includes('90,000'),
    )!;
    expect(price.change).toContain('100,000');
    // First charges (a machine charged to the site) and day ticks are not corrections.
    expect(a.corrections.filter((c) => c.what === V.purchaseChange)).toHaveLength(1);
    expect(a.corrections.some((c) => c.change.includes('dayWorked'))).toBe(false);
    const dates = a.corrections.map((c) => c.date);
    expect(dates).toEqual([...dates].sort());
  });
});

describe('who recorded, and dates', () => {
  it('recorded by = user names; System where the user is unknown; the purchase without a date is marked', async () => {
    const a = await of(f.siteA1);
    const by = (kind: string) => a.allLines.filter((l) => l.kind === kind).map((l) => l.recordedBy);
    expect(by('CLIENT_PAYMENT')).toEqual(Array(3).fill('Int mgr'));
    expect(by('WAGES')).toEqual(Array(4).fill('Int mgr'));
    expect(by('EXPENSE')).toEqual(['System', 'System']);
    const purchases = a.allLines.filter((l) => l.kind === 'MACHINE_PURCHASE');
    expect(purchases.filter((p) => p.note)).toHaveLength(1);
    expect(purchases.find((p) => p.note)!.recordedBy).toBe('Int mgr');
    expect(purchases.find((p) => !p.note)!.date).toBe('2026-11-12');
  });
});

describe('machine purchase without a date', () => {
  it('is dated when the charge was first made, not when the price changed later', async () => {
    const [m] = (await ds.query(
      `SELECT "machineNo" FROM machines WHERE id = ANY($1) AND "purchaseDate" IS NULL AND "chargeSiteId" = $2`,
      [machines, f.siteA1],
    )) as { machineNo: string }[];
    const rows = `FROM audit_logs WHERE "entityType" = 'Site' AND "entityId" = $1
        AND "newValue" ->> 'machinePurchase' LIKE $2`;
    const args = [f.siteA1, `${m!.machineNo} %`];
    await ds.query(
      `UPDATE audit_logs SET "createdAt" = '2026-11-05T10:00:00+05:30' WHERE id IN
         (SELECT id ${rows} AND "oldValue" ->> 'machinePurchase' IS NULL)`,
      args,
    );
    await ds.query(
      `UPDATE audit_logs SET "createdAt" = '2026-11-18T10:00:00+05:30', "userName" = 'Later Person' WHERE id IN
         (SELECT id ${rows} AND "oldValue" ->> 'machinePurchase' IS NOT NULL)`,
      args,
    );
    const a = await of(f.siteA1);
    const p = a.allLines.find((l) => l.ref === m!.machineNo)!;
    expect(p.date).toBe('2026-11-05');
    expect(p.recordedBy).toBe('Int mgr');
    expect(p.note).toBe(t.siteAudit.pdf.noPurchaseDate);
  });
});

describe('periods', () => {
  it('opening = in − out before from; closing = opening + in − out; from the first line to today closes at the cash', async () => {
    const whole = await of(f.siteA1);
    const c = await costsOf(f.siteA1);
    const period = { from: '2026-11-08', to: '2026-11-12' };
    const a = await of(f.siteA1, period);
    const before = whole.allLines.filter((l) => l.date < period.from);
    const opening = subMoney(
      sumKind(before, ['CLIENT_PAYMENT']),
      sumMoney(before.filter((l) => l.direction === 'out').map((l) => l.amount)),
    );
    expect(a.flow.opening).toBe(opening);
    const inside = whole.allLines.filter((l) => l.date >= period.from && l.date <= period.to);
    const exp = cashFlow(whole.allLines, period);
    expect(a.flow.closing).toBe(
      sumMoney([opening, totalsByKind(inside).in, `-${totalsByKind(inside).out}`]),
    );
    expect(a.flow.closing).toBe(exp.closing);
    expect(a.flow.rows.every((r) => r.date >= period.from && r.date <= period.to)).toBe(true);

    const first = whole.allLines.map((l) => l.date).sort()[0]!;
    const all = await of(f.siteA1, {
      from: first,
      to: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' }),
    });
    expect(all.flow.opening).toBe('0.00');
    expect(all.flow.closing).toBe(c.cash);
    // the summary is always the whole project, whatever the period
    expect(a.costs).toEqual(c);
    // voided entries use their own date
    expect(a.voided.every((v) => v.date >= period.from && v.date <= period.to)).toBe(true);
  });

  it('a hire paid twice, one payment voided: only the recorded allocation is cash out', async () => {
    const a = await of(f.siteA1);
    expect(a.allLines.filter((l) => l.kind === 'SUPPLIER_HIRE').map((l) => l.amount)).toEqual([
      '5000.00',
    ]);
  });
});

describe('still owed', () => {
  it('client outstanding = the site; suppliers + hires + workers + estimate = total cost − paid out', async () => {
    const a = await of(f.siteA1);
    const c = await costsOf(f.siteA1);
    expect(a.owed.client).toBe(c.outstanding);
    expect(a.owed.suppliers.map((s) => s.owed)).toEqual(['6500.00']);
    expect(a.owed.hires.map((h) => h.owed)).toEqual(['15000.00']);
    expect(a.owed.workers.map((w) => w.owed)).toEqual([
      subMoney('6000', wagePaidShare('5000', '900', '6000', '9000')),
    ]);
    expect(a.owed.estimate).toBe(c.labourEstimated);
    expect(a.owed.total).toBe(subMoney(c.total, c.paidOut));
    expect(cmpMoney(a.owed.estimate, '0')).toBe(1);
  });

  it('refuses when the site is unknown', async () => {
    await expect(of('11111111-1111-4111-8111-111111111111')).rejects.toMatchObject({
      message: t.siteAudit.errors.notFound,
    });
  });
});

describe('refuses to print when the figures differ', () => {
  it('throws the mismatch error when the site says one cent more was paid out', async () => {
    const real = costsModule.siteCosts;
    const spy = vi.spyOn(costsModule, 'siteCosts').mockImplementation(async (...args) => {
      const map = await real(...args);
      for (const [id, c] of map) map.set(id, { ...c, paidOut: sumMoney([c.paidOut, '0.01']) });
      return map;
    });
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      await expect(of(f.siteA1)).rejects.toMatchObject({
        name: 'AppError',
        message: t.siteAudit.errors.mismatch,
      });
      expect(quiet).toHaveBeenCalledWith(
        '[site-audit] figures differ',
        expect.objectContaining({ differ: expect.arrayContaining(['out']) }),
      );
    } finally {
      spy.mockRestore();
      quiet.mockRestore();
    }
    await expect(of(f.siteA1)).resolves.toBeTruthy();
  });
});
