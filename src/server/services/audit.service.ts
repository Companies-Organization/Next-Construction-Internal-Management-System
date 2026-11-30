import 'server-only';
import { In, type DataSource, type EntityManager } from 'typeorm';
import { AuditLog } from '@/server/entities';
import type { Actor } from './types';

const REDACTED_KEYS = new Set(['passwordHash', 'password', 'confirmPassword', 'tokenVersion']);

export interface AuditEntry {
  entityType: string;
  entityId?: string | null;
  action: string;
  oldValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
}

function toJson(v: unknown): unknown {
  if (v instanceof Date) return v.toISOString();
  return v;
}

/** Removes secrets and makes values JSON-safe. */
export function sanitize(
  obj: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!obj) return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (REDACTED_KEYS.has(k)) continue;
    out[k] = toJson(v);
  }
  return out;
}

/** Returns only the fields whose values differ, as { old, new } snapshots. */
export function diff<T extends object>(
  before: T,
  after: Partial<T>,
): { oldValue: Record<string, unknown>; newValue: Record<string, unknown> } | null {
  const oldValue: Record<string, unknown> = {};
  const newValue: Record<string, unknown> = {};
  for (const key of Object.keys(after) as (keyof T)[]) {
    const a = toJson(before[key]);
    const b = toJson(after[key]);
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      oldValue[key as string] = a;
      newValue[key as string] = b;
    }
  }
  return Object.keys(newValue).length ? { oldValue, newValue } : null;
}

/** Writes one audit row. Pass the transaction's EntityManager so it commits atomically with the change. */
export async function recordAudit(
  em: EntityManager,
  actor: Pick<Actor, 'id' | 'fullName' | 'ip'> | null,
  entry: AuditEntry,
): Promise<void> {
  const repo = em.getRepository(AuditLog);
  const row = repo.create({
    userId: actor?.id ?? null,
    userName: actor?.fullName ?? null,
    ip: actor?.ip ?? null,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    action: entry.action,
    oldValue: sanitize(entry.oldValue),
    newValue: sanitize(entry.newValue),
  });
  await repo.save(row);
}

export interface HistoryEntry {
  id: string;
  at: string;
  userName: string | null;
  action: string;
  changes: { field: string; from: unknown; to: unknown }[];
}

/** Audit rows for one record, newest first, with UPDATE rows broken into field changes. */
export function getEntityHistory(
  ds: DataSource,
  entityType: string,
  entityId: string,
): Promise<HistoryEntry[]> {
  return getEntitiesHistory(ds, entityType, [entityId]);
}

/** Like `getEntityHistory`, for records that share one timeline (e.g. a document's revisions). */
export async function getEntitiesHistory(
  ds: DataSource,
  entityType: string,
  entityIds: string[],
): Promise<HistoryEntry[]> {
  const logs = await ds.getRepository(AuditLog).find({
    where: { entityType, entityId: In(entityIds) },
    order: { createdAt: 'DESC' },
    take: 200,
  });
  return logs.map((l) => {
    const keys = new Set([...Object.keys(l.oldValue ?? {}), ...Object.keys(l.newValue ?? {})]);
    return {
      id: l.id,
      at: l.createdAt.toISOString(),
      userName: l.userName,
      action: l.action,
      changes:
        l.action === 'UPDATE'
          ? [...keys].map((k) => ({
              field: k,
              from: l.oldValue?.[k] ?? null,
              to: l.newValue?.[k] ?? null,
            }))
          : [],
    };
  });
}
