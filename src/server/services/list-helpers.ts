import 'server-only';
import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import type { ParsedListQuery } from '@/lib/validation/list-query';

/** Escapes % and _ so user text is matched literally in ILIKE. */
export function likePattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

/** Applies sorting from a whitelist of { columnId: 'alias.column' }. Unknown ids are ignored. */
export function applySorting<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  sorting: ParsedListQuery['sorting'],
  allowed: Record<string, string>,
  fallback: { column: string; desc: boolean },
): void {
  let applied = false;
  for (const s of sorting) {
    const col = allowed[s.id];
    if (!col) continue;
    if (applied) qb.addOrderBy(col, s.desc ? 'DESC' : 'ASC', s.desc ? 'NULLS LAST' : 'NULLS FIRST');
    else qb.orderBy(col, s.desc ? 'DESC' : 'ASC', s.desc ? 'NULLS LAST' : 'NULLS FIRST');
    applied = true;
  }
  if (!applied) qb.orderBy(fallback.column, fallback.desc ? 'DESC' : 'ASC');
}

export function filterValues(q: ParsedListQuery, id: string): string[] {
  const f = q.columnFilters.find((c) => c.id === id);
  if (!f) return [];
  return (Array.isArray(f.value) ? f.value : [f.value]).filter((v) => v !== '');
}

export function applyPaging<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  q: ParsedListQuery,
): void {
  qb.skip(q.pageIndex * q.pageSize).take(q.pageSize);
}

/** A date-range filter ("from:YYYY-MM-DD" / "to:YYYY-MM-DD"); either end may be missing. */
export function dateRangeFilter(
  q: ParsedListQuery,
  id: string,
): { from: string | null; to: string | null } {
  const values = filterValues(q, id);
  const get = (p: string) => {
    const v = values.find((x) => x.startsWith(`${p}:`))?.slice(p.length + 1);
    return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
  };
  return { from: get('from'), to: get('to') };
}
