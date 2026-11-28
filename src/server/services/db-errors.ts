import 'server-only';

/** A Postgres unique violation (23505), optionally for one named index. */
export function isUniqueViolation(err: unknown, index?: string): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const e = err as { code?: unknown; constraint?: unknown; driverError?: { constraint?: unknown } };
  const isUnique = e.code === '23505';
  if (!isUnique) return false;
  if (!index) return true;
  return e.constraint === index || e.driverError?.constraint === index;
}
