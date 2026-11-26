import 'server-only';
import type { DataSource, EntityTarget } from 'typeorm';
import type { ParsedListQuery } from '@/lib/validation/list-query';
import { AppError } from '@/server/auth/errors';
import type { LookupEntity } from '@/server/entities/lookup.base';
import { diff, recordAudit } from './audit.service';
import type { Actor } from './types';

/** Describes one editable list. Table/column names here are code constants, never user input. */
export interface LookupDef {
  entity: EntityTarget<LookupEntity>;
  /** Audit-log entity type, e.g. 'EmployeeType'. */
  entityType: string;
  table: string;
  /** SQL that counts live records using the value with id $1. */
  usageSql: string;
  inUseMessage: string;
  /** Optional extra boolean column on this list. */
  flagColumn?: string;
  /** Optional extra pick-one column, with the values it may hold. */
  choiceColumn?: string;
  choices?: readonly string[];
  choiceRequiredMessage?: string;
}

export interface LookupRow {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  /** How many records use this value. */
  useCount: number;
  flag: boolean;
  choice: string | null;
}

export async function listLookup(
  ds: DataSource,
  def: LookupDef,
  opts: { activeOnly?: boolean } = {},
): Promise<LookupRow[]> {
  const flag = def.flagColumn ? `t."${def.flagColumn}"` : 'false';
  const choice = def.choiceColumn ? `t."${def.choiceColumn}"` : 'NULL';
  const rows: (Omit<LookupRow, 'useCount'> & { useCount: string })[] = await ds.query(
    `SELECT t.id, t.name, t.description, t."isActive", ${flag} AS flag, ${choice} AS choice,
            (${def.usageSql.replaceAll('$1', 't.id')}) AS "useCount"
       FROM ${def.table} t
      WHERE t."deletedAt" IS NULL ${opts.activeOnly ? 'AND t."isActive" = true' : ''}
      ORDER BY t."sortOrder", t.name`,
  );
  return rows.map((r) => ({ ...r, useCount: Number(r.useCount) }));
}

/** Search / status filter / sort / paging in memory (these lists are short). */
export function queryLookupRows(
  rows: LookupRow[],
  q: ParsedListQuery,
): { rows: LookupRow[]; total: number } {
  let out = rows;
  const s = q.globalFilter.toLowerCase();
  if (s)
    out = out.filter(
      (r) => r.name.toLowerCase().includes(s) || (r.description ?? '').toLowerCase().includes(s),
    );
  const status = q.columnFilters.find((f) => f.id === 'isActive')?.value;
  const wanted = Array.isArray(status) ? status : status ? [status] : [];
  if (wanted.length) out = out.filter((r) => wanted.includes(String(r.isActive)));
  const sort = q.sorting[0];
  if (sort && (sort.id === 'name' || sort.id === 'useCount')) {
    const k = sort.id;
    out = [...out].sort((a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0) * (sort.desc ? -1 : 1));
  }
  const start = q.pageIndex * q.pageSize;
  return { rows: out.slice(start, start + q.pageSize), total: out.length };
}

async function assertNameFree(
  ds: DataSource,
  def: LookupDef,
  name: string,
  exceptId?: string,
): Promise<void> {
  const qb = ds
    .getRepository(def.entity)
    .createQueryBuilder('t')
    .where('lower(t.name) = lower(:name)', { name });
  if (exceptId) qb.andWhere('t.id <> :exceptId', { exceptId });
  if (await qb.getOne())
    throw new AppError('Please fix the highlighted fields.', {
      name: ['This name already exists'],
    });
}

/** The choice value to store, checked against the list's allowed values. */
function choiceValue(def: LookupDef, choice: string | null): Record<string, unknown> {
  if (!def.choiceColumn) return {};
  if (!choice || !def.choices?.includes(choice))
    throw new AppError('Please fix the highlighted fields.', {
      choice: [def.choiceRequiredMessage ?? 'Choose a value'],
    });
  return { [def.choiceColumn]: choice };
}

export async function createLookup(
  ds: DataSource,
  def: LookupDef,
  input: { name: string; description: string | null; flag: boolean; choice: string | null },
  actor: Actor,
): Promise<void> {
  const extra = choiceValue(def, input.choice);
  await assertNameFree(ds, def, input.name);
  await ds.transaction(async (em) => {
    const repo = em.getRepository(def.entity);
    const max = await repo.maximum('sortOrder');
    const row = repo.create({
      name: input.name,
      description: input.description,
      ...(def.flagColumn ? { [def.flagColumn]: input.flag } : {}),
      ...extra,
      isActive: true,
      sortOrder: (max ?? 0) + 1,
      createdBy: actor.id,
      updatedBy: actor.id,
    });
    await repo.save(row);
    await recordAudit(em, actor, {
      entityType: def.entityType,
      entityId: row.id,
      action: 'CREATE',
      newValue: {
        name: input.name,
        description: input.description,
        ...(def.flagColumn ? { [def.flagColumn]: input.flag } : {}),
        ...extra,
      },
    });
  });
}

export async function updateLookup(
  ds: DataSource,
  def: LookupDef,
  input: {
    id: string;
    name: string;
    description: string | null;
    isActive: boolean;
    flag: boolean;
    choice: string | null;
  },
  actor: Actor,
): Promise<void> {
  const extra = choiceValue(def, input.choice);
  await assertNameFree(ds, def, input.name, input.id);
  await ds.transaction(async (em) => {
    const repo = em.getRepository(def.entity);
    const row = await repo.findOne({ where: { id: input.id } });
    if (!row) throw new AppError('Not found.');
    const changes: Record<string, unknown> = {
      name: input.name,
      description: input.description,
      isActive: input.isActive,
    };
    if (def.flagColumn) changes[def.flagColumn] = input.flag;
    Object.assign(changes, extra);
    const d = diff(row as unknown as Record<string, unknown>, changes);
    if (!d) return;
    Object.assign(row, changes, { updatedBy: actor.id });
    await repo.save(row);
    await recordAudit(em, actor, {
      entityType: def.entityType,
      entityId: row.id,
      action: 'UPDATE',
      ...d,
    });
  });
}

/** Deletes an unused value; a value in use can only be archived. */
export async function deleteLookup(
  ds: DataSource,
  def: LookupDef,
  id: string,
  actor: Actor,
): Promise<void> {
  await ds.transaction(async (em) => {
    const repo = em.getRepository(def.entity);
    const row = await repo.findOne({ where: { id } });
    if (!row) throw new AppError('Not found.');
    const [{ n }] = (await em.query(`SELECT (${def.usageSql}) AS n`, [id])) as [{ n: string }];
    if (Number(n) > 0) throw new AppError(def.inUseMessage);
    await repo.softDelete(id);
    await recordAudit(em, actor, {
      entityType: def.entityType,
      entityId: id,
      action: 'DELETE',
      oldValue: { name: row.name },
    });
  });
}
