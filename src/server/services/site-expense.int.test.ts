/**
 * Site expenses: numbers, costs and cash, edits, voids, locks, refusals and the lists
 * (test database only).
 */
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { formatExpenseNo } from '@/lib/site-expenses';
import { cmpMoney, sumMoney, subMoney } from '@/lib/site-money';
import { DEFAULT_EXPENSE_TYPES } from '@/lib/site-expenses';
import { t } from '@/lib/strings/en';
import { expenseSchema, updateExpenseSchema } from '@/lib/validation/site-expense';
import { ExpenseType } from '@/server/entities';
import { openTestDb } from '@/test/db';
import { addFile } from '@/test/portal-fixture';
import { dropWorkFixture, makeWorkFixture, type WorkFixture } from '@/test/work-fixture';
import { EXPENSE_TYPES } from './lookups';
import { createLookup, deleteLookup, updateLookup } from './lookup.service';
import { listCounts } from './lists.service';
import { siteCosts } from './site-costs.service';
import {
  createExpense,
  expenseFormOptions,
  listSiteExpenses,
  siteExpenseTotals,
  siteExpenses,
  updateExpense,
  voidExpense,
} from './site-expense.service';
import { deleteSite } from './site.service';

const E = t.siteExpenses;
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
let fuel = '';
let food = '';
let archived = '';
const typeIds: string[] = [];

beforeAll(async () => {
  ds = await openTestDb();
  f = await makeWorkFixture(ds);
  const make = async (name: string, isActive = true) => {
    const id = (await ds.getRepository(ExpenseType).save({ name: `${name} ${f.tag}`, isActive }))
      .id;
    typeIds.push(id);
    return id;
  };
  fuel = await make('Fuel');
  food = await make('Food');
  archived = await make('Old', false);
});

afterAll(async () => {
  const ids = (await ds.query(`SELECT id FROM site_expenses WHERE "siteId" = ANY($1)`, [
    [f.siteA1, f.siteA2, f.siteB],
  ])) as { id: string }[];
  await ds.query(`DELETE FROM site_expenses WHERE "siteId" = ANY($1)`, [
    [f.siteA1, f.siteA2, f.siteB],
  ]);
  await ds.query(
    `DELETE FROM audit_logs WHERE "entityType" IN ('SiteExpense', 'ExpenseType') AND ("entityId" = ANY($1) OR "userId" = $2)`,
    [[...ids.map((i) => i.id), ...typeIds], f.admin.id],
  );
  await ds.query(`DELETE FROM expense_types WHERE id = ANY($1)`, [typeIds]);
  await dropWorkFixture(ds, f);
  await ds.destroy();
});

const input = (over: Record<string, unknown> = {}) =>
  expenseSchema.parse({
    siteId: f.siteA1,
    typeId: fuel,
    date: '2026-11-20',
    amount: '5000',
    method: 'CASH',
    referenceNo: '',
    notes: 'Diesel for the mixer',
    billFileId: '',
    ...over,
  });

const edit = (id: string, over: Record<string, unknown> = {}) =>
  updateExpenseSchema.parse({
    id,
    typeId: fuel,
    date: '2026-11-20',
    amount: '5000',
    method: 'CASH',
    referenceNo: '',
    notes: 'Diesel for the mixer',
    billFileId: '',
    ...over,
  });

const cost = async (siteId = f.siteA1) => (await siteCosts(ds, [siteId])).get(siteId)!;
const err = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: unknown) => e as { message: string; fieldErrors?: Record<string, string[]> },
  );
const auditRows = (type: string, id: string) =>
  ds.query(
    `SELECT action, "oldValue", "newValue", "userName" FROM audit_logs
      WHERE "entityType" = $1 AND "entityId" = $2 ORDER BY "createdAt"`,
    [type, id],
  ) as Promise<
    {
      action: string;
      oldValue: Record<string, unknown> | null;
      newValue: Record<string, unknown> | null;
      userName: string;
    }[]
  >;

describe('record', () => {
  it('records EXP-.....; audit SiteExpense CREATE and a Site line; costs.expenses, total, paidOut up; cash down by the amount', async () => {
    const a0 = await cost();
    const { id, expenseNo } = await createExpense(ds, input(), f.admin);
    expect(expenseNo).toMatch(/^EXP-\d{5}$/);
    const a1 = await cost();
    expect(a1.expenses).toBe(sumMoney([a0.expenses, '5000']));
    expect(a1.total).toBe(sumMoney([a0.total, '5000']));
    expect(a1.paidOut).toBe(sumMoney([a0.paidOut, '5000']));
    expect(a1.cash).toBe(subMoney(a0.cash, '5000'));
    expect(a1.profit).toBe(subMoney(a0.profit, '5000'));

    const [create] = await auditRows('SiteExpense', id);
    expect(create).toMatchObject({ action: 'CREATE', userName: 'Int Admin' });
    expect(create!.newValue).toMatchObject({ expenseNo, type: `Fuel ${f.tag}` });
    const site = (await auditRows('Site', f.siteA1)).filter((r) => r.newValue?.expenseAdded);
    expect(site.at(-1)!.newValue!.expenseAdded).toBe(`${expenseNo} Fuel ${f.tag} — Rs 5,000.00`);
  });

  it('numbers never repeat and follow the sequence', async () => {
    const a = await createExpense(ds, input({ amount: '1' }), f.admin);
    const b = await createExpense(ds, input({ amount: '1' }), f.admin);
    const n = (s: string) => Number(s.slice(4));
    expect(n(b.expenseNo)).toBe(n(a.expenseNo) + 1);
    expect(formatExpenseNo(n(a.expenseNo))).toBe(a.expenseNo);
  });

  it('refuses a cancelled site, an archived type, an unknown bill file, another purpose, amount 0', async () => {
    await ds.query(`UPDATE sites SET status = 'CANCELLED' WHERE id = $1`, [f.siteB]);
    expect(await err(createExpense(ds, input({ siteId: f.siteB }), f.admin))).toMatchObject({
      message: E.errors.siteCancelled,
    });
    expect(await err(createExpense(ds, input({ typeId: archived }), f.admin))).toMatchObject({
      fieldErrors: { typeId: [E.errors.typeArchived] },
    });
    expect(
      await err(
        createExpense(ds, input({ billFileId: '11111111-1111-4111-8111-111111111111' }), f.admin),
      ),
    ).toMatchObject({ fieldErrors: { billFileId: ['Upload the file again.'] } });
    const wrong = await addFile(ds, null, 'PAYMENT_SLIP');
    f.fileIds.push(wrong);
    expect(await err(createExpense(ds, input({ billFileId: wrong }), f.admin))).toMatchObject({
      fieldErrors: { billFileId: ['Upload the file again.'] },
    });
    const good = await addFile(ds, null, 'EXPENSE_BILL');
    f.fileIds.push(good);
    expect(await err(createExpense(ds, input({ billFileId: good }), f.admin))).toBeNull();
    expect(expenseSchema.safeParse({ ...input(), amount: '0' }).success).toBe(false);
  });
});

describe('edit', () => {
  it('changes amount, type and date with a diff in the audit; costs follow', async () => {
    const { id, expenseNo } = await createExpense(ds, input({ amount: '5000' }), f.admin);
    const before = await cost();
    await updateExpense(
      ds,
      edit(id, { amount: '4500', typeId: food, date: '2026-11-21' }),
      f.admin,
    );
    const after = await cost();
    expect(after.expenses).toBe(subMoney(before.expenses, '500'));
    expect(after.cash).toBe(sumMoney([before.cash, '500']));
    const rows = await auditRows('SiteExpense', id);
    const upd = rows.find((r) => r.action === 'UPDATE')!;
    expect(upd.oldValue).toMatchObject({
      amount: 'Rs 5,000.00',
      type: `Fuel ${f.tag}`,
      date: '2026-11-20',
    });
    expect(upd.newValue).toMatchObject({
      amount: 'Rs 4,500.00',
      type: `Food ${f.tag}`,
      date: '2026-11-21',
    });
    expect(Object.keys(upd.newValue!)).not.toContain('method');
    const site = (await auditRows('Site', f.siteA1)).filter((r) => r.newValue?.expenseChanged);
    expect(String(site.at(-1)!.newValue!.expenseChanged)).toContain(expenseNo);
    expect(String(site.at(-1)!.oldValue!.expenseChanged)).toContain('Rs 5,000.00');
  });

  it('an archived type stays on an expense that already has it; a change to it is refused', async () => {
    const { id } = await createExpense(ds, input(), f.admin);
    await ds.query(`UPDATE expense_types SET "isActive" = false WHERE id = $1`, [fuel]);
    try {
      expect(await err(updateExpense(ds, edit(id, { amount: '6000' }), f.admin))).toBeNull();
      expect(await err(updateExpense(ds, edit(id, { typeId: archived }), f.admin))).toMatchObject({
        fieldErrors: { typeId: [E.errors.typeArchived] },
      });
      const opts = await expenseFormOptions(ds, fuel);
      expect(opts.types.map((o) => o.value)).toContain(fuel);
    } finally {
      await ds.query(`UPDATE expense_types SET "isActive" = true WHERE id = $1`, [fuel]);
    }
  });

  it('writes nothing when nothing changed', async () => {
    const { id } = await createExpense(ds, input(), f.admin);
    const n0 = (await auditRows('SiteExpense', id)).length;
    await updateExpense(ds, edit(id), f.admin);
    expect((await auditRows('SiteExpense', id)).length).toBe(n0);
  });
});

describe('void', () => {
  it('stores reason, who and when; costs go back; a second void and an edit after void are refused', async () => {
    const a0 = await cost();
    const { id } = await createExpense(ds, input({ amount: '2500.50' }), f.admin);
    await voidExpense(ds, id, 'Wrong site', f.admin);
    const a1 = await cost();
    expect(a1.expenses).toBe(a0.expenses);
    expect(a1.cash).toBe(a0.cash);
    const [row] = (await ds.query(
      `SELECT status, "voidReason", "voidedByName", "voidedAt" FROM site_expenses WHERE id = $1`,
      [id],
    )) as { status: string; voidReason: string; voidedByName: string; voidedAt: Date }[];
    expect(row).toMatchObject({
      status: 'VOIDED',
      voidReason: 'Wrong site',
      voidedByName: 'Int Admin',
    });
    expect(row!.voidedAt).toBeInstanceOf(Date);
    expect(await err(voidExpense(ds, id, 'Again', f.admin))).toMatchObject({
      message: E.errors.alreadyVoided,
    });
    expect(await err(updateExpense(ds, edit(id), f.admin))).toMatchObject({
      message: E.errors.alreadyVoided,
    });
    expect((await auditRows('SiteExpense', id)).map((r) => r.action)).toEqual(['CREATE', 'VOID']);
  });

  it('edit and void at the same time: one wins, the other gets a clean AppError', async () => {
    const { id } = await createExpense(ds, input({ amount: '100' }), f.admin);
    const results = await Promise.all([
      err(updateExpense(ds, edit(id, { amount: '200' }), f.admin)),
      err(voidExpense(ds, id, 'Race test', f.admin)),
    ]);
    const [edited, voided] = results;
    expect(voided).toBeNull();
    // Edit first, then void: both fine. Void first: the edit is refused cleanly.
    if (edited) expect(edited.message).toBe(E.errors.alreadyVoided);
    const [row] = (await ds.query(`SELECT status FROM site_expenses WHERE id = $1`, [id])) as {
      status: string;
    }[];
    expect(row!.status).toBe('VOIDED');
  });

  it('two voids at the same time: exactly one succeeds', async () => {
    const { id } = await createExpense(ds, input({ amount: '100' }), f.admin);
    const r = await Promise.all([
      err(voidExpense(ds, id, 'First void', f.admin)),
      err(voidExpense(ds, id, 'Second void', f.admin)),
    ]);
    expect(r.filter((x) => x === null)).toHaveLength(1);
    expect(r.find((x) => x)!.message).toBe(E.errors.alreadyVoided);
  });
});

describe('lists, totals and deletes', () => {
  it('totals by type count recorded expenses only; the list filters by type, status and date', async () => {
    const site = f.siteA2;
    const a = await createExpense(
      ds,
      input({ siteId: site, amount: '700', typeId: fuel, date: '2026-11-02' }),
      f.admin,
    );
    await createExpense(
      ds,
      input({ siteId: site, amount: '300.25', typeId: food, date: '2026-11-05' }),
      f.admin,
    );
    const v = await createExpense(
      ds,
      input({ siteId: site, amount: '99', typeId: fuel, date: '2026-11-07' }),
      f.admin,
    );
    await voidExpense(ds, v.id, 'Entered twice', f.admin);

    const totals = await siteExpenseTotals(ds, site);
    expect(totals.map((x) => [x.typeName, x.total])).toEqual([
      [`Food ${f.tag}`, '300.25'],
      [`Fuel ${f.tag}`, '700.00'],
    ]);
    expect(sumMoney(totals.map((x) => x.total))).toBe((await cost(site)).expenses);

    const all = await listSiteExpenses(ds, q(), site);
    expect(all.total).toBe(3);
    const rec = await listSiteExpenses(
      ds,
      q({ columnFilters: [{ id: 'status', value: ['RECORDED'] }] }),
      site,
    );
    expect(rec.rows.map((r) => r.expenseNo)).toContain(a.expenseNo);
    expect(rec.total).toBe(2);
    const fuelOnly = await listSiteExpenses(
      ds,
      q({ columnFilters: [{ id: 'typeId', value: [fuel] }] }),
      site,
    );
    expect(fuelOnly.total).toBe(2);
    const range = await listSiteExpenses(
      ds,
      q({ columnFilters: [{ id: 'date', value: ['from:2026-11-04', 'to:2026-11-06'] }] }),
      site,
    );
    expect(range.rows.map((r) => r.amount)).toEqual(['300.25']);
    const search = await listSiteExpenses(ds, q({ globalFilter: a.expenseNo }), site);
    expect(search.total).toBe(1);
    expect((await siteExpenses(ds, site)).filter((r) => r.status === 'VOIDED')).toHaveLength(1);
    expect(all.rows.every((r) => cmpMoney(r.amount, '0') > 0)).toBe(true);
  });

  it('deleteSite is refused with only a voided expense', async () => {
    const site = f.siteB;
    await ds.query(`UPDATE sites SET status = 'IN_PROGRESS' WHERE id = $1`, [site]);
    const { id } = await createExpense(ds, input({ siteId: site }), f.admin);
    await voidExpense(ds, id, 'Not needed', f.admin);
    const e = await err(deleteSite(ds, site, f.admin));
    expect(e?.message).toContain('expenses');
    expect(e?.message).not.toBeUndefined();
  });

  it('deleteLookup refuses a used type; the seven default types exist after migrations; the list has counts', async () => {
    expect(await err(deleteLookup(ds, EXPENSE_TYPES, fuel, f.admin))).toMatchObject({
      message: expect.stringContaining('site expenses'),
    });
    const names = (
      (await ds.query(`SELECT name FROM expense_types WHERE "deletedAt" IS NULL`)) as {
        name: string;
      }[]
    ).map((r) => r.name);
    for (const n of DEFAULT_EXPENSE_TYPES) expect(names).toContain(n);
    const counts = await listCounts(ds);
    expect(counts.expenseTypes.total).toBeGreaterThanOrEqual(7);
    // A new type can be created and archived through the shared lookup code.
    await createLookup(
      ds,
      EXPENSE_TYPES,
      { name: `Zz ${f.tag}`, description: null, flag: false, choice: null },
      f.admin,
    );
    const [made] = (await ds.query(`SELECT id FROM expense_types WHERE name = $1`, [
      `Zz ${f.tag}`,
    ])) as { id: string }[];
    typeIds.push(made!.id);
    await updateLookup(
      ds,
      EXPENSE_TYPES,
      {
        id: made!.id,
        name: `Zz ${f.tag}`,
        description: null,
        isActive: false,
        flag: false,
        choice: null,
      },
      f.admin,
    );
    expect(await err(deleteLookup(ds, EXPENSE_TYPES, made!.id, f.admin))).toBeNull();
  });
});
