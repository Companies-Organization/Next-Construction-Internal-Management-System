import 'server-only';
import Decimal from 'decimal.js';
import type { DataSource, EntityManager } from 'typeorm';
import { formatDate } from '@/lib/format';
import { formatLkr } from '@/lib/money';
import { formatExpenseNo } from '@/lib/site-expenses';
import { money } from '@/lib/site-money';
import type { PaymentMethod, PaymentStatus } from '@/lib/sites';
import { t } from '@/lib/strings/en';
import type { ParsedListQuery } from '@/lib/validation/list-query';
import type { ExpenseData, UpdateExpenseData } from '@/lib/validation/site-expense';
import { AppError } from '@/server/auth/errors';
import { SiteExpense } from '@/server/entities';
import { diff, recordAudit } from './audit.service';
import { assertFilesExist } from './file.service';
import { dateRangeFilter, filterValues, likePattern } from './list-helpers';
import { recordedSql } from './site-money.sql';
import { lockSite } from './site.service';
import { nextNo } from './supplier.service';
import type { Actor } from './types';

const E = t.siteExpenses;
const FIX = 'Please fix the highlighted fields.';
type Db = DataSource | EntityManager;
const m2 = (v: string | number | null | undefined) => money(new Decimal(v ?? 0));

// ---------- Shapes ----------

export interface ExpenseRow {
  id: string;
  expenseNo: string;
  siteId: string;
  typeId: string;
  typeName: string;
  date: string;
  amount: string;
  method: PaymentMethod;
  referenceNo: string | null;
  notes: string | null;
  billFileId: string | null;
  status: PaymentStatus;
  voidReason: string | null;
  voidedByName: string | null;
  voidedAt: string | null;
  recordedByName: string | null;
}

export interface ExpenseTypeTotal {
  typeId: string;
  typeName: string;
  total: string;
}

// ---------- Reads ----------

const EXPENSE_SELECT = `
  SELECT e.id, e."expenseNo", e."siteId", e."typeId", ty.name AS "typeName", e.date::text AS date,
         e.amount::text AS amount, e.method, e."referenceNo", e.notes, e."billFileId", e.status,
         e."voidReason", e."voidedByName", e."voidedAt", u."fullName" AS "recordedByName"
    FROM site_expenses e
    JOIN expense_types ty ON ty.id = e."typeId"
    LEFT JOIN users u ON u.id = e."createdBy"`;

type RawExpense = Omit<ExpenseRow, 'voidedAt'> & { voidedAt: Date | null };

const toRow = (r: RawExpense): ExpenseRow => ({
  ...r,
  amount: m2(r.amount),
  voidedAt: r.voidedAt ? new Date(r.voidedAt).toISOString() : null,
});

const EXPENSE_SORT: Record<string, string> = {
  expenseNo: '"expenseNo"',
  date: 'date',
  amount: 'amount::numeric',
  typeName: '"typeName"',
  method: 'method',
  status: 'status',
};

/** The Expenses tab of one site. */
export async function listSiteExpenses(
  ds: Db,
  q: ParsedListQuery,
  siteId: string,
): Promise<{ rows: ExpenseRow[]; total: number }> {
  const where: string[] = ['e."deletedAt" IS NULL', 'e."siteId" = $1'];
  const params: unknown[] = [siteId];
  if (q.globalFilter) {
    params.push(likePattern(q.globalFilter));
    const n = params.length;
    where.push(
      `(e."expenseNo" ILIKE $${n} OR e."referenceNo" ILIKE $${n} OR e.notes ILIKE $${n} OR ty.name ILIKE $${n})`,
    );
  }
  for (const [id, col] of [
    ['typeId', 'e."typeId"::text'],
    ['method', 'e.method::text'],
    ['status', 'e.status::text'],
  ] as const) {
    const v = filterValues(q, id);
    if (v.length) {
      params.push(v);
      where.push(`${col} = ANY($${params.length})`);
    }
  }
  const range = dateRangeFilter(q, 'date');
  if (range.from) {
    params.push(range.from);
    where.push(`e.date >= $${params.length}`);
  }
  if (range.to) {
    params.push(range.to);
    where.push(`e.date <= $${params.length}`);
  }
  const inner = `${EXPENSE_SELECT} WHERE ${where.join(' AND ')}`;
  const order =
    q.sorting
      .filter((x) => EXPENSE_SORT[x.id])
      .map((x) => `${EXPENSE_SORT[x.id]} ${x.desc ? 'DESC' : 'ASC'}`)
      .join(', ') || 'date DESC, "expenseNo" DESC';
  const [{ total }] = (await ds.query(
    `SELECT COUNT(*)::int AS total FROM (${inner}) x`,
    params,
  )) as [{ total: number }];
  const rows = (await ds.query(
    `SELECT * FROM (${inner}) x ORDER BY ${order} LIMIT ${q.pageSize} OFFSET ${q.pageIndex * q.pageSize}`,
    params,
  )) as RawExpense[];
  return { rows: rows.map(toRow), total };
}

/** Every expense of a site (voided too, marked), for the site report. */
export async function siteExpenses(db: Db, siteId: string): Promise<ExpenseRow[]> {
  const rows = (await db.query(
    `${EXPENSE_SELECT} WHERE e."siteId" = $1 AND e."deletedAt" IS NULL
      ORDER BY e.date, e."expenseNo"`,
    [siteId],
  )) as RawExpense[];
  return rows.map(toRow);
}

/** What a site spent, by type (recorded expenses only). One site: the costs card and the report. */
export async function siteExpenseTotals(db: Db, siteId: string): Promise<ExpenseTypeTotal[]> {
  const rows = (await db.query(
    `SELECT ty.id AS "typeId", ty.name AS "typeName", SUM(e.amount)::text AS total
       FROM site_expenses e JOIN expense_types ty ON ty.id = e."typeId"
      WHERE e."siteId" = $1 AND ${recordedSql('e')}
      GROUP BY ty.id, ty.name ORDER BY MIN(ty."sortOrder"), ty.name`,
    [siteId],
  )) as ExpenseTypeTotal[];
  return rows.map((r) => ({ ...r, total: m2(r.total) }));
}

/**
 * Types for the form: active ones, plus the one this expense already has even if archived.
 * `includeArchived` is for the list's filter, which must reach old expenses too.
 */
export async function expenseFormOptions(
  ds: Db,
  currentTypeId?: string | null,
  includeArchived = false,
) {
  const rows = (await ds.query(
    `SELECT id, name, "isActive" FROM expense_types
      WHERE "deletedAt" IS NULL AND ("isActive" OR id = $1 OR $2::boolean) ORDER BY "sortOrder", name`,
    [currentTypeId ?? null, includeArchived],
  )) as { id: string; name: string; isActive: boolean }[];
  return {
    types: rows.map((r) => ({
      value: r.id,
      label: r.isActive ? r.name : `${r.name}${E.archivedSuffix}`,
    })),
  };
}
export type ExpenseFormOptions = Awaited<ReturnType<typeof expenseFormOptions>>;

// ---------- Writes ----------

async function checkType(
  em: EntityManager,
  typeId: string,
  errors: Record<string, string[]>,
  currentTypeId?: string,
): Promise<string> {
  const [ty] = (await em.query(
    `SELECT name, "isActive" FROM expense_types WHERE id = $1 AND "deletedAt" IS NULL`,
    [typeId],
  )) as { name: string; isActive: boolean }[];
  if (!ty) errors.typeId = [E.errors.typeNotFound];
  else if (!ty.isActive && typeId !== currentTypeId) errors.typeId = [E.errors.typeArchived];
  return ty?.name ?? '';
}

const summary = (no: string, type: string, amount: string) =>
  `${no} ${type} — ${formatLkr(amount)}`;

function snapshot(e: SiteExpense, type: string): Record<string, unknown> {
  return {
    type,
    date: e.date,
    amount: formatLkr(e.amount),
    method: e.method,
    referenceNo: e.referenceNo,
    notes: e.notes,
    billFileId: e.billFileId,
  };
}

export async function createExpense(
  ds: DataSource,
  input: ExpenseData,
  actor: Actor,
): Promise<{ id: string; expenseNo: string }> {
  if (input.billFileId)
    await assertFilesExist(ds, [
      { id: input.billFileId, purpose: 'EXPENSE_BILL', field: 'billFileId' },
    ]);
  return ds.transaction(async (em) => {
    const site = await lockSite(em, input.siteId);
    if (site.status === 'CANCELLED') throw new AppError(E.errors.siteCancelled);
    const errors: Record<string, string[]> = {};
    const typeName = await checkType(em, input.typeId, errors);
    if (Object.keys(errors).length) throw new AppError(FIX, errors);

    const repo = em.getRepository(SiteExpense);
    const e = repo.create({
      expenseNo: formatExpenseNo(await nextNo(em, 'site_expense_no_seq')),
      siteId: site.id,
      typeId: input.typeId,
      date: input.date,
      amount: input.amount,
      method: input.method,
      referenceNo: input.referenceNo,
      notes: input.notes,
      billFileId: input.billFileId,
      status: 'RECORDED',
      createdBy: actor.id,
      updatedBy: actor.id,
    });
    await repo.save(e);
    await recordAudit(em, actor, {
      entityType: 'SiteExpense',
      entityId: e.id,
      action: 'CREATE',
      newValue: { expenseNo: e.expenseNo, site: site.siteNo, ...snapshot(e, typeName) },
    });
    await recordAudit(em, actor, {
      entityType: 'Site',
      entityId: site.id,
      action: 'UPDATE',
      newValue: { expenseAdded: summary(e.expenseNo, typeName, e.amount) },
    });
    return { id: e.id, expenseNo: e.expenseNo };
  });
}

/** Locks the site, then the expense (always this order), and reads it fresh. */
async function lockExpense(em: EntityManager, id: string) {
  const [pre] = (await em.query(
    `SELECT "siteId" FROM site_expenses WHERE id = $1 AND "deletedAt" IS NULL`,
    [id],
  )) as { siteId: string }[];
  if (!pre) throw new AppError(E.errors.notFound);
  const site = await lockSite(em, pre.siteId);
  await em.query(`SELECT id FROM site_expenses WHERE id = $1 FOR UPDATE`, [id]);
  const expense = await em.getRepository(SiteExpense).findOneOrFail({ where: { id } });
  return { site, expense };
}

const typeNameOf = async (em: EntityManager, id: string): Promise<string> => {
  const [ty] = (await em.query(`SELECT name FROM expense_types WHERE id = $1`, [id])) as {
    name: string;
  }[];
  return ty?.name ?? '';
};

/** Edit an expense that is not voided. The site cannot change: void it and record it again. */
export async function updateExpense(
  ds: DataSource,
  input: UpdateExpenseData,
  actor: Actor,
): Promise<void> {
  if (input.billFileId)
    await assertFilesExist(ds, [
      { id: input.billFileId, purpose: 'EXPENSE_BILL', field: 'billFileId' },
    ]);
  await ds.transaction(async (em) => {
    const { site, expense: e } = await lockExpense(em, input.id);
    if (e.status === 'VOIDED') throw new AppError(E.errors.alreadyVoided);
    const errors: Record<string, string[]> = {};
    const typeName = await checkType(em, input.typeId, errors, e.typeId);
    if (Object.keys(errors).length) throw new AppError(FIX, errors);

    const oldType = await typeNameOf(em, e.typeId);
    const before = snapshot(e, oldType);
    const oldText = `${summary(e.expenseNo, oldType, e.amount)} (${formatDate(e.date)})`;
    Object.assign(e, {
      typeId: input.typeId,
      date: input.date,
      amount: input.amount,
      method: input.method,
      referenceNo: input.referenceNo,
      notes: input.notes,
      billFileId: input.billFileId,
      updatedBy: actor.id,
    });
    await em.getRepository(SiteExpense).save(e);
    const d = diff(before, snapshot(e, typeName));
    if (!d) return;
    await recordAudit(em, actor, {
      entityType: 'SiteExpense',
      entityId: e.id,
      action: 'UPDATE',
      ...d,
    });
    await recordAudit(em, actor, {
      entityType: 'Site',
      entityId: site.id,
      action: 'UPDATE',
      oldValue: { expenseChanged: oldText },
      newValue: {
        expenseChanged: `${summary(e.expenseNo, typeName, e.amount)} (${formatDate(e.date)})`,
      },
    });
  });
}

export async function voidExpense(
  ds: DataSource,
  id: string,
  reason: string,
  actor: Actor,
): Promise<void> {
  await ds.transaction(async (em) => {
    const { site, expense: e } = await lockExpense(em, id);
    if (e.status === 'VOIDED') throw new AppError(E.errors.alreadyVoided);
    Object.assign(e, {
      status: 'VOIDED',
      voidedAt: new Date(),
      voidedByName: actor.fullName,
      voidReason: reason,
      updatedBy: actor.id,
    });
    await em.getRepository(SiteExpense).save(e);
    await recordAudit(em, actor, {
      entityType: 'SiteExpense',
      entityId: e.id,
      action: 'VOID',
      oldValue: { status: 'RECORDED' },
      newValue: { status: 'VOIDED', reason },
    });
    await recordAudit(em, actor, {
      entityType: 'Site',
      entityId: site.id,
      action: 'UPDATE',
      newValue: {
        expenseVoided: `${summary(e.expenseNo, await typeNameOf(em, e.typeId), e.amount)}: ${reason}`,
      },
    });
  });
}
