'use server';
import { revalidatePath } from 'next/cache';
import { OFFERED_DOCUMENT_TYPES } from '@/lib/documents';
import type { ActionResult } from '@/lib/action-result';
import {
  documentIdSchema,
  newDocumentSchema,
  updateDocumentSchema,
  voidDocumentSchema,
} from '@/lib/validation/document';
import { listQuerySchema, type ListResult } from '@/lib/validation/list-query';
import { actorFor } from '@/server/actions/actor';
import { runAction } from '@/server/actions/safe-action';
import { requireRole } from '@/server/auth/require-role';
import { getDataSource } from '@/server/db/data-source';
import * as documents from '@/server/services/document.service';

/** Documents are Admin-only for now. */
const ROLES = ['ADMIN'] as const;

const refresh = (id?: string) => {
  revalidatePath('/documents');
  if (id) revalidatePath(`/documents/${id}`);
};

export async function listDocumentsAction(
  raw: unknown,
): Promise<ActionResult<ListResult<documents.DocumentRow>>> {
  return runAction(listQuerySchema, raw, async (q) => {
    await requireRole(ROLES);
    return documents.listDocuments(await getDataSource(), q, OFFERED_DOCUMENT_TYPES);
  });
}

export async function createDocumentAction(raw: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(newDocumentSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    const created = await documents.createDraft(await getDataSource(), input, actor);
    refresh();
    return created;
  });
}

export async function updateDocumentAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(updateDocumentSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    await documents.updateDraft(await getDataSource(), input, actor);
    refresh(input.id);
    return undefined;
  });
}

export async function deleteDocumentAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(documentIdSchema, raw, async ({ id }) => {
    const actor = await actorFor(ROLES);
    await documents.deleteDraft(await getDataSource(), id, actor);
    refresh(id);
    return undefined;
  });
}

export async function issueDocumentAction(
  raw: unknown,
): Promise<ActionResult<{ id: string; ref: string }>> {
  return runAction(documentIdSchema, raw, async ({ id }) => {
    const actor = await actorFor(ROLES);
    const issued = await documents.issueDocument(await getDataSource(), id, actor);
    refresh(id);
    return issued;
  });
}

export async function reviseDocumentAction(
  raw: unknown,
): Promise<ActionResult<{ id: string; ref: string }>> {
  return runAction(documentIdSchema, raw, async ({ id }) => {
    const actor = await actorFor(ROLES);
    const revised = await documents.reviseDocument(await getDataSource(), id, actor);
    refresh(id);
    return revised;
  });
}

export async function voidDocumentAction(raw: unknown): Promise<ActionResult<undefined>> {
  return runAction(voidDocumentSchema, raw, async (input) => {
    const actor = await actorFor(ROLES);
    await documents.voidDocument(await getDataSource(), input, actor);
    refresh(input.id);
    return undefined;
  });
}

export async function convertToInvoiceAction(raw: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(documentIdSchema, raw, async ({ id }) => {
    const actor = await actorFor(ROLES);
    const invoice = await documents.convertToInvoice(await getDataSource(), id, actor);
    refresh(id);
    return invoice;
  });
}
