import 'server-only';
import type { DataSource } from 'typeorm';
import { formatDateValue } from '@/lib/format';
import type { ParsedListQuery } from '@/lib/validation/list-query';
import { dateRangeFilter, filterValues, likePattern } from './list-helpers';

/** Sign-in and protection events (everything else in the log is a data change). */
export const SECURITY_ACTIONS = [
  'LOGIN',
  'LOGIN_FAILED',
  'ACCOUNT_LOCKED',
  'LOGOUT',
  'LOGOUT_ALL',
  'SESSION_REVOKED',
  'TOKEN_REUSE_DETECTED',
  'PASSWORD_CHANGE',
  'PASSWORD_RESET',
  'ENABLE',
  'DISABLE',
  'RATE_LIMITED',
  'CSRF_REJECTED',
  'ACCESS_DENIED',
] as const;

export interface AuditLogRow {
  id: string;
  at: string;
  userId: string | null;
  userName: string | null;
  ip: string | null;
  entityType: string;
  entityId: string | null;
  action: string;
  details: string;
  security: boolean;
}

function short(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  const s = typeof v === 'string' ? formatDateValue(v) : JSON.stringify(v);
  return s.length > 80 ? `${s.slice(0, 77)}…` : s;
}

/** One readable line from the old/new values: "status: RECORDED → VOIDED; reason: …". */
function detailsOf(
  oldValue: Record<string, unknown> | null,
  newValue: Record<string, unknown> | null,
) {
  const keys = [...new Set([...Object.keys(oldValue ?? {}), ...Object.keys(newValue ?? {})])];
  const text = keys
    .slice(0, 6)
    .map((k) => {
      const from = oldValue?.[k];
      const to = newValue?.[k];
      if (oldValue && k in oldValue && newValue && k in newValue)
        return `${k}: ${short(from)} → ${short(to)}`;
      return `${k}: ${short(to ?? from)}`;
    })
    .join('; ');
  return text.length > 400 ? `${text.slice(0, 397)}…` : text;
}

const SORT: Record<string, string> = {
  at: 'a."createdAt"',
  action: 'a.action',
  userName: 'a."userName"',
};

/** The audit log for admins: search, filters (kind, action, user, dates) and paging. */
export async function listAuditLog(
  ds: DataSource,
  q: ParsedListQuery,
): Promise<{ rows: AuditLogRow[]; total: number }> {
  const where: string[] = ['TRUE'];
  const params: unknown[] = [];
  const add = (sql: (n: number) => string, value: unknown) => {
    params.push(value);
    where.push(sql(params.length));
  };
  if (q.globalFilter) {
    const p = likePattern(q.globalFilter);
    add(
      (n) =>
        `(a."userName" ILIKE $${n} OR a.action ILIKE $${n} OR a."entityType" ILIKE $${n} OR a.ip ILIKE $${n}
          OR a."entityId" ILIKE $${n} OR a."newValue"::text ILIKE $${n} OR a."oldValue"::text ILIKE $${n})`,
      p,
    );
  }
  const kind = filterValues(q, 'kind');
  if (kind.length === 1)
    add(
      (n) => `(a.action = ANY($${n}) OR a."entityType" = 'Auth') = ${kind[0] === 'security'}`,
      [...SECURITY_ACTIONS],
    );
  const actions = filterValues(q, 'action');
  if (actions.length) add((n) => `a.action = ANY($${n})`, actions);
  const users = filterValues(q, 'userId');
  if (users.length) add((n) => `a."userId"::text = ANY($${n})`, users);
  const types = filterValues(q, 'entityType');
  if (types.length) add((n) => `a."entityType" = ANY($${n})`, types);
  const range = dateRangeFilter(q, 'date');
  if (range.from)
    add((n) => `a."createdAt" >= ($${n}::date AT TIME ZONE 'Asia/Colombo')`, range.from);
  if (range.to)
    add((n) => `a."createdAt" < (($${n}::date + 1) AT TIME ZONE 'Asia/Colombo')`, range.to);

  const whereSql = where.join(' AND ');
  const order =
    q.sorting
      .filter((s) => SORT[s.id])
      .map((s) => `${SORT[s.id]} ${s.desc ? 'DESC' : 'ASC'}`)
      .join(', ') || 'a."createdAt" DESC';
  const [{ total }] = (await ds.query(
    `SELECT COUNT(*)::int AS total FROM audit_logs a WHERE ${whereSql}`,
    params,
  )) as [{ total: number }];
  const rows = (await ds.query(
    `SELECT a.id, a."createdAt", a."userId", a."userName", a.ip, a."entityType", a."entityId", a.action,
            a."oldValue", a."newValue"
       FROM audit_logs a WHERE ${whereSql}
      ORDER BY ${order} LIMIT ${q.pageSize} OFFSET ${q.pageIndex * q.pageSize}`,
    params,
  )) as {
    id: string;
    createdAt: Date;
    userId: string | null;
    userName: string | null;
    ip: string | null;
    entityType: string;
    entityId: string | null;
    action: string;
    oldValue: Record<string, unknown> | null;
    newValue: Record<string, unknown> | null;
  }[];
  return {
    total,
    rows: rows.map((r) => ({
      id: r.id,
      at: r.createdAt.toISOString(),
      userId: r.userId,
      userName: r.userName,
      // Security events from the protection layer keep the IP in their details.
      ip: r.ip ?? (typeof r.newValue?.ip === 'string' ? r.newValue.ip : null),
      entityType: r.entityType,
      entityId: r.entityId,
      action: r.action,
      details: detailsOf(r.oldValue, r.newValue),
      security:
        r.entityType === 'Auth' || (SECURITY_ACTIONS as readonly string[]).includes(r.action),
    })),
  };
}

/** Filter choices: actions and record types that appear in the log, and the users. */
export async function auditLogFilterOptions(ds: DataSource) {
  const [actions, types, users] = await Promise.all([
    ds.query(`SELECT DISTINCT action FROM audit_logs ORDER BY 1`) as Promise<{ action: string }[]>,
    ds.query(`SELECT DISTINCT "entityType" AS t FROM audit_logs ORDER BY 1`) as Promise<
      { t: string }[]
    >,
    ds.query(
      `SELECT id AS value, "fullName" || ' (@' || username || ')' AS label FROM users ORDER BY "fullName"`,
    ) as Promise<{ value: string; label: string }[]>,
  ]);
  return {
    actions: actions.map((a) => a.action),
    entityTypes: types.map((x) => x.t),
    users,
  };
}
