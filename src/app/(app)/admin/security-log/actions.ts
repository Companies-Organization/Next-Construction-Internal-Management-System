'use server';
import type { ActionResult } from '@/lib/action-result';
import { listQuerySchema, type ListResult } from '@/lib/validation/list-query';
import { runAction } from '@/server/actions/safe-action';
import { requireRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import { listAuditLog, type AuditLogRow } from '@/server/services/audit-log.service';

export async function listAuditLogAction(
  raw: unknown,
): Promise<ActionResult<ListResult<AuditLogRow>>> {
  return runAction(listQuerySchema, raw, async (q) => {
    await requireRole(['ADMIN']);
    return listAuditLog(await getDataSource(), q);
  });
}
