import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { DataSource, EntityManager } from 'typeorm';
import { clientDisplayName } from '@/lib/clients';
import {
  clientToBlock,
  documentFileName,
  documentRef,
  DOCUMENT_TYPES,
  documentTotals,
  documentView,
  canTransition,
  formatDocumentNo,
  type DocumentStatus,
  type DocumentType,
  type DocumentView,
  type Letterhead,
} from '@/lib/documents';
import { formatLkr } from '@/lib/money';
import { t } from '@/lib/strings/en';
import type { DocumentData, UpdateDocumentData } from '@/lib/validation/document';
import type { ParsedListQuery } from '@/lib/validation/list-query';
import { AppError } from '@/server/auth/errors';
import { DocumentLine, SalesDocument, StoredFile } from '@/server/entities';
import { MissingFileError, storage } from '@/server/storage/storage';
import { diff, getEntitiesHistory, recordAudit, type HistoryEntry } from './audit.service';
import { FALLBACK_LETTERHEAD, getCompanyProfile, toLetterhead } from './company-profile.service';
import { isUniqueViolation } from './db-errors';
import { dateRangeFilter, filterValues, likePattern } from './list-helpers';
import { siteMoney } from './site.service';
import type { Actor } from './types';

const E = t.documents.errors;
const FIX = t.common.fixFields;

const SEQUENCES: Record<DocumentType, string> = {
  PROPOSAL: 'proposal_no_seq',
  QUOTATION: 'quotation_no_seq',
  INVOICE: 'invoice_no_seq',
};

const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });

// ---------- Shapes ----------

export interface DocumentRow {
  id: string;
  number: string | null;
  revision: number;
  ref: string;
  type: DocumentType;
  status: DocumentStatus;
  title: string;
  toName: string;
  clientId: string | null;
  siteId: string | null;
  siteNo: string | null;
  siteName: string | null;
  issueDate: string | null;
  total: string;
}

export interface DocumentLink {
  id: string;
  ref: string;
  status: DocumentStatus;
}

export interface DocumentLineDto {
  description: string;
  quantity: string;
  unit: string | null;
  rate: string;
  amount: string;
}

export interface DocumentDetail {
  id: string;
  type: DocumentType;
  status: DocumentStatus;
  number: string | null;
  revision: number;
  ref: string;
  title: string;
  clientId: string | null;
  clientName: string | null;
  siteId: string | null;
  siteLabel: string | null;
  toBlock: string;
  issueDate: string | null;
  validUntil: string | null;
  dueDate: string | null;
  scope: string | null;
  notes: string | null;
  terms: string | null;
  lines: DocumentLineDto[];
  subtotal: string;
  discount: string;
  vatPercent: string | null;
  vatAmount: string;
  total: string;
  /** Live site figures: only for an invoice with a site. */
  site: { received: string; outstanding: string; totalDue: string } | null;
  source: DocumentLink | null;
  previous: DocumentLink | null;
  next: DocumentLink | null;
  convertedTo: DocumentLink | null;
  issuedAt: string | null;
  issuedByName: string | null;
  voidedAt: string | null;
  voidedByName: string | null;
  voidReason: string | null;
  asAt: string;
}

export interface DocumentFormOptions {
  clients: { value: string; label: string; toBlock: string }[];
  sites: { value: string; label: string; clientId: string }[];
  defaultTerms: string | null;
}

// ---------- Helpers ----------

interface DocRefs {
  clientId: string | null;
  siteId: string | null;
  toBlock: string;
}

/** Checks the client and site, fills the client from the site, and the To block from the client. */
async function resolveRefs(
  em: EntityManager,
  v: { clientId: string | null; siteId: string | null; toBlock: string | null },
): Promise<DocRefs> {
  const errors: Record<string, string[]> = {};
  let clientId = v.clientId;
  let site: { id: string; clientId: string } | undefined;
  if (v.siteId) {
    [site] = (await em.query(
      `SELECT id, "clientId" FROM sites WHERE id = $1 AND "deletedAt" IS NULL`,
      [v.siteId],
    )) as { id: string; clientId: string }[];
    if (!site) errors.siteId = [E.siteNotFound];
    else if (clientId && site.clientId !== clientId) errors.siteId = [E.siteNotClients];
    else if (!clientId) clientId = site.clientId;
  }
  let toBlock = v.toBlock;
  if (clientId) {
    const [c] = (await em.query(
      `SELECT "clientType", "companyName", "firstName", "lastName", "addressLine", city
         FROM clients WHERE id = $1 AND "deletedAt" IS NULL`,
      [clientId],
    )) as {
      clientType: 'INDIVIDUAL' | 'COMPANY';
      companyName: string | null;
      firstName: string;
      lastName: string;
      addressLine: string;
      city: string | null;
    }[];
    if (!c) errors.clientId = [E.clientNotFound];
    else if (!toBlock) toBlock = clientToBlock({ name: clientDisplayName(c), ...c });
  }
  if (!toBlock && !errors.clientId) errors.toBlock = [E.toBlockRequired];
  if (Object.keys(errors).length) throw new AppError(FIX, errors);
  return { clientId, siteId: v.siteId, toBlock: toBlock! };
}

function totalsOrThrow(lines: { quantity: string; rate: string }[], d: string, vat: string | null) {
  const r = documentTotals(lines, d, vat);
  if (!r.ok) throw new AppError(FIX, { [r.field]: [r.message] });
  return r;
}

/** Locks the given documents in id order and returns the first one's fresh row. */
async function lockDocuments(
  em: EntityManager,
  ids: string[],
  firstId: string,
): Promise<SalesDocument> {
  await em.query(
    `SELECT id FROM documents WHERE id = ANY($1) AND "deletedAt" IS NULL ORDER BY id FOR UPDATE`,
    [ids],
  );
  const d = await em.getRepository(SalesDocument).findOne({ where: { id: firstId } });
  if (!d) throw new AppError(E.notFound);
  return d;
}

const lockDocument = (em: EntityManager, id: string) => lockDocuments(em, [id], id);

async function insertLines(
  em: EntityManager,
  documentId: string,
  lines: { description: string; quantity: string; unit: string | null; rate: string }[],
  amounts: string[],
): Promise<void> {
  if (!lines.length) return;
  await em.getRepository(DocumentLine).insert(
    lines.map((l, i) => ({
      documentId,
      position: i,
      description: l.description,
      quantity: l.quantity,
      unit: l.unit,
      rate: l.rate,
      amount: amounts[i]!,
    })),
  );
}

const copyLines = (em: EntityManager, fromId: string, toId: string) =>
  em.query(
    `INSERT INTO document_lines ("documentId", position, description, quantity, unit, rate, amount)
     SELECT $2, position, description, quantity, unit, rate, amount FROM document_lines WHERE "documentId" = $1`,
    [fromId, toId],
  );

const linesText = (lines: { description: string; quantity: string; rate: string }[]): string =>
  lines.map((l) => `${l.description} ${l.quantity} × ${formatLkr(l.rate)}`).join('; ');

function snapshot(
  d: Pick<
    SalesDocument,
    | 'title'
    | 'clientId'
    | 'siteId'
    | 'toBlock'
    | 'issueDate'
    | 'validUntil'
    | 'dueDate'
    | 'scope'
    | 'discount'
    | 'vatPercent'
    | 'total'
    | 'notes'
    | 'terms'
  >,
  items: string,
) {
  return {
    title: d.title,
    clientId: d.clientId,
    siteId: d.siteId,
    toBlock: d.toBlock,
    issueDate: d.issueDate,
    validUntil: d.validUntil,
    dueDate: d.dueDate,
    scope: d.scope,
    discount: d.discount,
    vatPercent: d.vatPercent,
    total: d.total,
    notes: d.notes,
    terms: d.terms,
    items,
  };
}

async function currentLinesText(em: EntityManager, id: string): Promise<string> {
  const rows = (await em.query(
    `SELECT description, quantity::text AS quantity, rate::text AS rate FROM document_lines
      WHERE "documentId" = $1 ORDER BY position`,
    [id],
  )) as { description: string; quantity: string; rate: string }[];
  return linesText(rows);
}

/** A database rule that fired under concurrency, as a message the form can show. */
function mapDbError(err: unknown): never {
  if (isUniqueViolation(err, 'UQ_documents_open_revision')) throw new AppError(E.draftOpen);
  if (isUniqueViolation(err, 'UQ_documents_source')) throw new AppError(E.alreadyConvertedNow);
  throw err;
}

// ---------- Drafts ----------

export async function createDraft(
  ds: DataSource,
  input: DocumentData,
  actor: Actor,
): Promise<{ id: string }> {
  return ds.transaction(async (em) => {
    const refs = await resolveRefs(em, input);
    const totals = totalsOrThrow(input.lines, input.discount, input.vatPercent);
    const repo = em.getRepository(SalesDocument);
    const d = await repo.save(
      repo.create({
        type: input.type,
        status: 'DRAFT',
        number: null,
        revision: 1,
        ...refs,
        title: input.title,
        issueDate: input.issueDate,
        validUntil: input.validUntil,
        dueDate: input.dueDate,
        scope: input.scope,
        subtotal: totals.subtotal,
        discount: totals.discount,
        vatPercent: input.vatPercent,
        vatAmount: totals.vatAmount,
        total: totals.total,
        notes: input.notes,
        terms: input.terms,
        createdBy: actor.id,
        updatedBy: actor.id,
      }),
    );
    await insertLines(em, d.id, input.lines, totals.amounts);
    await recordAudit(em, actor, {
      entityType: 'Document',
      entityId: d.id,
      action: 'CREATE',
      newValue: {
        type: d.type,
        ...snapshot(d, linesText(input.lines)),
      },
    });
    return { id: d.id };
  });
}

export async function updateDraft(
  ds: DataSource,
  input: UpdateDocumentData,
  actor: Actor,
): Promise<void> {
  await ds.transaction(async (em) => {
    const d = await lockDocument(em, input.id);
    if (d.status !== 'DRAFT') throw new AppError(E.notDraft);
    if (d.type !== input.type) throw new AppError(FIX, { type: [E.typeFixed] });
    const refs = await resolveRefs(em, input);
    const totals = totalsOrThrow(input.lines, input.discount, input.vatPercent);
    const before = snapshot(d, await currentLinesText(em, d.id));
    const next = {
      ...refs,
      title: input.title,
      issueDate: input.issueDate,
      validUntil: input.validUntil,
      dueDate: input.dueDate,
      scope: input.scope,
      subtotal: totals.subtotal,
      discount: totals.discount,
      vatPercent: input.vatPercent,
      vatAmount: totals.vatAmount,
      total: totals.total,
      notes: input.notes,
      terms: input.terms,
    };
    try {
      await em.getRepository(SalesDocument).update(d.id, { ...next, updatedBy: actor.id });
      await em.query(`DELETE FROM document_lines WHERE "documentId" = $1`, [d.id]);
      await insertLines(em, d.id, input.lines, totals.amounts);
    } catch (err) {
      mapDbError(err);
    }
    const after = snapshot({ ...d, ...next }, linesText(input.lines));
    const changes = diff(before, after);
    if (changes)
      await recordAudit(em, actor, {
        entityType: 'Document',
        entityId: d.id,
        action: 'UPDATE',
        ...changes,
      });
  });
}

export async function deleteDraft(ds: DataSource, id: string, actor: Actor): Promise<void> {
  await ds.transaction(async (em) => {
    const d = await lockDocument(em, id);
    if (d.status !== 'DRAFT') throw new AppError(E.notDraft);
    const items = await currentLinesText(em, id);
    await em.getRepository(SalesDocument).softDelete(id);
    await recordAudit(em, actor, {
      entityType: 'Document',
      entityId: id,
      action: 'DELETE',
      oldValue: { type: d.type, ...snapshot(d, items) },
    });
  });
}

// ---------- Issue, revise, void, convert ----------

export async function issueDocument(
  ds: DataSource,
  id: string,
  actor: Actor,
): Promise<{ id: string; ref: string }> {
  return ds.transaction(async (em) => {
    const [head] = (await em.query(
      `SELECT "previousRevisionId" FROM documents WHERE id = $1 AND "deletedAt" IS NULL`,
      [id],
    )) as { previousRevisionId: string | null }[];
    if (!head) throw new AppError(E.notFound);
    const prevId = head.previousRevisionId;
    const d = await lockDocuments(em, prevId ? [id, prevId] : [id], id);
    if (!canTransition(d.status, 'ISSUED')) throw new AppError(E.alreadyIssued);

    const refs = await resolveRefs(em, d);
    const lines = (await em.query(
      `SELECT description, quantity::text AS quantity, unit, rate::text AS rate
         FROM document_lines WHERE "documentId" = $1 ORDER BY position`,
      [id],
    )) as { description: string; quantity: string; unit: string | null; rate: string }[];
    const errors: Record<string, string[]> = {};
    if (d.type !== 'PROPOSAL' && !lines.length) errors.lines = [E.needLines];
    const issueDate = d.issueDate ?? todayIso();
    if (d.validUntil && d.validUntil < issueDate) errors.validUntil = [E.dateBeforeIssue];
    if (d.dueDate && d.dueDate < issueDate) errors.dueDate = [E.dateBeforeIssue];
    if (Object.keys(errors).length) throw new AppError(FIX, errors);
    const totals = totalsOrThrow(lines, d.discount, d.vatPercent);

    let number = d.number;
    if (prevId) {
      const prev = await em.getRepository(SalesDocument).findOne({ where: { id: prevId } });
      if (!prev || !canTransition(prev.status, 'SUPERSEDED')) throw new AppError(E.notIssued);
      await em
        .getRepository(SalesDocument)
        .update(prevId, { status: 'SUPERSEDED', updatedBy: actor.id });
      number = prev.number;
      await recordAudit(em, actor, {
        entityType: 'Document',
        entityId: prevId,
        action: 'SUPERSEDE',
        oldValue: { status: 'ISSUED' },
        newValue: {
          status: 'SUPERSEDED',
          supersededBy: documentRef(prev.number, d.revision),
        },
      });
    } else {
      const [{ n }] = (await em.query(`SELECT nextval('${SEQUENCES[d.type]}')::int AS n`)) as [
        { n: number },
      ];
      number = formatDocumentNo(d.type, n);
    }

    const profile = (await getCompanyProfile(em)) ?? FALLBACK_LETTERHEAD;
    try {
      await em.getRepository(SalesDocument).update(id, {
        ...refs,
        status: 'ISSUED',
        number,
        issueDate,
        subtotal: totals.subtotal,
        vatAmount: totals.vatAmount,
        total: totals.total,
        letterhead: toLetterhead(profile),
        logoFileId: profile.logoFileId,
        issuedAt: new Date(),
        issuedBy: actor.id,
        issuedByName: actor.fullName,
        updatedBy: actor.id,
      });
    } catch (err) {
      mapDbError(err);
    }
    const ref = documentRef(number, d.revision);
    await recordAudit(em, actor, {
      entityType: 'Document',
      entityId: id,
      action: 'ISSUE',
      oldValue: { status: 'DRAFT' },
      newValue: { status: 'ISSUED', ref, issueDate, total: totals.total },
    });
    return { id, ref };
  });
}

export async function reviseDocument(
  ds: DataSource,
  id: string,
  actor: Actor,
): Promise<{ id: string; ref: string }> {
  return ds.transaction(async (em) => {
    const d = await lockDocument(em, id);
    if (d.status !== 'ISSUED') throw new AppError(E.notIssued);
    const [open] = (await em.query(
      `SELECT 1 FROM documents WHERE type = $1 AND number = $2 AND status = 'DRAFT' AND "deletedAt" IS NULL`,
      [d.type, d.number],
    )) as unknown[];
    if (open) throw new AppError(E.draftOpen);
    const repo = em.getRepository(SalesDocument);
    let created: SalesDocument;
    try {
      created = await repo.save(
        repo.create({
          type: d.type,
          status: 'DRAFT',
          number: d.number,
          revision: d.revision + 1,
          clientId: d.clientId,
          siteId: d.siteId,
          toBlock: d.toBlock,
          title: d.title,
          issueDate: null,
          validUntil: d.validUntil,
          dueDate: d.dueDate,
          scope: d.scope,
          subtotal: d.subtotal,
          discount: d.discount,
          vatPercent: d.vatPercent,
          vatAmount: d.vatAmount,
          total: d.total,
          notes: d.notes,
          terms: d.terms,
          sourceDocumentId: d.sourceDocumentId,
          previousRevisionId: d.id,
          createdBy: actor.id,
          updatedBy: actor.id,
        }),
      );
    } catch (err) {
      mapDbError(err);
    }
    await copyLines(em, d.id, created.id);
    const ref = documentRef(d.number, created.revision);
    await recordAudit(em, actor, {
      entityType: 'Document',
      entityId: d.id,
      action: 'REVISE',
      newValue: { revision: created.revision, ref },
    });
    await recordAudit(em, actor, {
      entityType: 'Document',
      entityId: created.id,
      action: 'CREATE',
      newValue: { type: d.type, ref, revisionOf: documentRef(d.number, d.revision) },
    });
    return { id: created.id, ref };
  });
}

export async function voidDocument(
  ds: DataSource,
  input: { id: string; reason: string },
  actor: Actor,
): Promise<void> {
  await ds.transaction(async (em) => {
    const d = await lockDocument(em, input.id);
    if (!canTransition(d.status, 'VOIDED')) throw new AppError(E.notIssued);
    const [open] = (await em.query(
      `SELECT 1 FROM documents WHERE type = $1 AND number = $2 AND status = 'DRAFT' AND "deletedAt" IS NULL`,
      [d.type, d.number],
    )) as unknown[];
    if (open) throw new AppError(E.draftOpenVoid);
    await em.getRepository(SalesDocument).update(d.id, {
      status: 'VOIDED',
      voidedAt: new Date(),
      voidedByName: actor.fullName,
      voidReason: input.reason,
      updatedBy: actor.id,
    });
    await recordAudit(em, actor, {
      entityType: 'Document',
      entityId: d.id,
      action: 'VOID',
      oldValue: { status: 'ISSUED' },
      newValue: {
        status: 'VOIDED',
        ref: documentRef(d.number, d.revision),
        reason: input.reason,
      },
    });
  });
}

export async function convertToInvoice(
  ds: DataSource,
  id: string,
  actor: Actor,
): Promise<{ id: string }> {
  return ds.transaction(async (em) => {
    const q = await lockDocument(em, id);
    if (q.type !== 'QUOTATION') throw new AppError(E.notQuotation);
    if (q.status !== 'ISSUED') throw new AppError(E.notIssued);
    const [live] = (await em.query(
      `SELECT i.number, i.revision FROM documents i
        WHERE i.type = 'INVOICE' AND i.status IN ('DRAFT', 'ISSUED') AND i."deletedAt" IS NULL
          AND i."sourceDocumentId" IN (SELECT id FROM documents WHERE type = 'QUOTATION' AND number = $1)
        LIMIT 1`,
      [q.number],
    )) as { number: string | null; revision: number }[];
    if (live)
      throw new AppError(
        E.alreadyConverted(documentRef(live.number, live.revision) || t.documents.statuses.DRAFT),
      );
    const repo = em.getRepository(SalesDocument);
    let inv: SalesDocument;
    try {
      inv = await repo.save(
        repo.create({
          type: 'INVOICE',
          status: 'DRAFT',
          number: null,
          revision: 1,
          clientId: q.clientId,
          siteId: q.siteId,
          toBlock: q.toBlock,
          title: q.title,
          scope: q.scope,
          subtotal: q.subtotal,
          discount: q.discount,
          vatPercent: q.vatPercent,
          vatAmount: q.vatAmount,
          total: q.total,
          terms: q.terms,
          sourceDocumentId: q.id,
          createdBy: actor.id,
          updatedBy: actor.id,
        }),
      );
    } catch (err) {
      mapDbError(err);
    }
    await copyLines(em, q.id, inv.id);
    const from = documentRef(q.number, q.revision);
    await recordAudit(em, actor, {
      entityType: 'Document',
      entityId: q.id,
      action: 'CONVERT',
      newValue: { invoiceDraft: inv.id, from },
    });
    await recordAudit(em, actor, {
      entityType: 'Document',
      entityId: inv.id,
      action: 'CREATE',
      newValue: { type: 'INVOICE', madeFrom: from, total: inv.total },
    });
    return { id: inv.id };
  });
}

// ---------- Reads ----------

const NAME_SQL = `CASE WHEN c."clientType" = 'COMPANY' AND c."companyName" IS NOT NULL
                       THEN c."companyName" ELSE c."firstName" || ' ' || c."lastName" END`;

const LIST_SELECT = `
  SELECT d.id, d.number, d.revision, d.type, d.status, d.title, d."toBlock", d."clientId", d."siteId",
         s."siteNo", s.name AS "siteName", d."issueDate"::text AS "issueDate", d.total::text AS total,
         (${NAME_SQL}) AS "clientName"
    FROM documents d
    LEFT JOIN clients c ON c.id = d."clientId"
    LEFT JOIN sites s ON s.id = d."siteId"`;

type RawRow = Omit<DocumentRow, 'ref' | 'toName'> & { toBlock: string; clientName: string | null };

const toRow = (r: RawRow): DocumentRow => ({
  id: r.id,
  number: r.number,
  revision: r.revision,
  ref: documentRef(r.number, r.revision),
  type: r.type,
  status: r.status,
  title: r.title,
  toName: r.clientName ?? r.toBlock.split('\n')[0] ?? '',
  clientId: r.clientId,
  siteId: r.siteId,
  siteNo: r.siteNo,
  siteName: r.siteName,
  issueDate: r.issueDate,
  total: r.total,
});

const LIST_SORT: Record<string, string> = {
  number: 'd.number',
  title: 'd.title',
  issueDate: 'd."issueDate"',
  total: 'd.total',
  type: 'd.type',
  status: 'd.status',
};

export async function listDocuments(
  ds: DataSource,
  q: ParsedListQuery,
  types: readonly DocumentType[] = DOCUMENT_TYPES,
): Promise<{ rows: DocumentRow[]; total: number }> {
  const params: unknown[] = [[...types]];
  const where: string[] = ['d."deletedAt" IS NULL', 'd.type::text = ANY($1)'];
  if (q.globalFilter) {
    params.push(likePattern(q.globalFilter));
    const n = params.length;
    where.push(
      `(d.number ILIKE $${n} OR d.title ILIKE $${n} OR d."toBlock" ILIKE $${n}
        OR (${NAME_SQL}) ILIKE $${n} OR s."siteNo" ILIKE $${n} OR s.name ILIKE $${n})`,
    );
  }
  for (const [id, col] of [
    ['type', 'd.type::text'],
    ['status', 'd.status::text'],
    ['clientId', 'd."clientId"::text'],
    ['siteId', 'd."siteId"::text'],
  ] as const) {
    const v = filterValues(q, id);
    if (v.length) {
      params.push(v);
      where.push(`${col} = ANY($${params.length})`);
    }
  }
  const range = dateRangeFilter(q, 'issueDate');
  if (range.from) {
    params.push(range.from);
    where.push(`d."issueDate" >= $${params.length}`);
  }
  if (range.to) {
    params.push(range.to);
    where.push(`d."issueDate" <= $${params.length}`);
  }
  const order =
    q.sorting
      .filter((s) => LIST_SORT[s.id])
      .map((s) => `${LIST_SORT[s.id]} ${s.desc ? 'DESC' : 'ASC'}`)
      .join(', ') || `COALESCE(d."issueDate", d."createdAt"::date) DESC, d."createdAt" DESC`;
  const [{ total }] = (await ds.query(
    `SELECT COUNT(*)::int AS total FROM documents d
       LEFT JOIN clients c ON c.id = d."clientId" LEFT JOIN sites s ON s.id = d."siteId"
      WHERE ${where.join(' AND ')}`,
    params,
  )) as [{ total: number }];
  const rows = (await ds.query(
    `${LIST_SELECT} WHERE ${where.join(' AND ')} ORDER BY ${order}
      LIMIT ${q.pageSize} OFFSET ${q.pageIndex * q.pageSize}`,
    params,
  )) as RawRow[];
  return { rows: rows.map(toRow), total };
}

async function link(
  db: DataSource | EntityManager,
  id: string | null,
): Promise<DocumentLink | null> {
  if (!id) return null;
  const [r] = (await db.query(
    `SELECT id, number, revision, status, type FROM documents WHERE id = $1 AND "deletedAt" IS NULL`,
    [id],
  )) as {
    id: string;
    number: string | null;
    revision: number;
    status: DocumentStatus;
    type: DocumentType;
  }[];
  if (!r) return null;
  return {
    id: r.id,
    ref: documentRef(r.number, r.revision) || t.documents.types[r.type],
    status: r.status,
  };
}

export async function getDocument(ds: DataSource, id: string): Promise<DocumentDetail | null> {
  const d = await ds.getRepository(SalesDocument).findOne({ where: { id } });
  if (!d) return null;
  const [lines, ctx, nextRow, convertedRow] = await Promise.all([
    ds.query(
      `SELECT description, quantity::text AS quantity, unit, rate::text AS rate, amount::text AS amount
         FROM document_lines WHERE "documentId" = $1 ORDER BY position`,
      [id],
    ) as Promise<DocumentLineDto[]>,
    ds.query(
      `SELECT (${NAME_SQL}) AS "clientName", s."siteNo" || ' · ' || s.name AS "siteLabel"
         FROM (SELECT 1) x
         LEFT JOIN clients c ON c.id = $1
         LEFT JOIN sites s ON s.id = $2`,
      [d.clientId, d.siteId],
    ) as Promise<{ clientName: string | null; siteLabel: string | null }[]>,
    ds.query(`SELECT id FROM documents WHERE "previousRevisionId" = $1 AND "deletedAt" IS NULL`, [
      id,
    ]) as Promise<{ id: string }[]>,
    d.type === 'QUOTATION'
      ? (ds.query(
          `SELECT id FROM documents WHERE "sourceDocumentId" = $1 AND "deletedAt" IS NULL
              AND status <> 'VOIDED' ORDER BY "createdAt" DESC LIMIT 1`,
          [id],
        ) as Promise<{ id: string }[]>)
      : Promise.resolve([] as { id: string }[]),
  ]);
  const money = d.type === 'INVOICE' && d.siteId ? await siteMoney(ds, d.siteId) : null;
  const [source, previous, next, convertedTo] = await Promise.all([
    link(ds, d.sourceDocumentId),
    link(ds, d.previousRevisionId),
    link(ds, nextRow[0]?.id ?? null),
    link(ds, convertedRow[0]?.id ?? null),
  ]);
  return {
    id: d.id,
    type: d.type,
    status: d.status,
    number: d.number,
    revision: d.revision,
    ref: documentRef(d.number, d.revision),
    title: d.title,
    clientId: d.clientId,
    clientName: ctx[0]?.clientName ?? null,
    siteId: d.siteId,
    siteLabel: ctx[0]?.siteLabel ?? null,
    toBlock: d.toBlock,
    issueDate: d.issueDate,
    validUntil: d.validUntil,
    dueDate: d.dueDate,
    scope: d.scope,
    notes: d.notes,
    terms: d.terms,
    lines,
    subtotal: d.subtotal,
    discount: d.discount,
    vatPercent: d.vatPercent,
    vatAmount: d.vatAmount,
    total: d.total,
    site: money
      ? { received: money.received, outstanding: money.outstanding, totalDue: money.totalDue }
      : null,
    source,
    previous,
    next,
    convertedTo,
    issuedAt: d.issuedAt?.toISOString() ?? null,
    issuedByName: d.issuedByName,
    voidedAt: d.voidedAt?.toISOString() ?? null,
    voidedByName: d.voidedByName,
    voidReason: d.voidReason,
    asAt: todayIso(),
  };
}

/** One timeline for a document and all its revisions. */
export async function getDocumentHistory(ds: DataSource, id: string): Promise<HistoryEntry[]> {
  const ids = (await ds.query(
    `SELECT $1::uuid AS id
     UNION
     SELECT d2.id FROM documents d1 JOIN documents d2 ON d2.type = d1.type AND d2.number = d1.number
      WHERE d1.id = $1`,
    [id],
  )) as { id: string }[];
  return getEntitiesHistory(
    ds,
    'Document',
    ids.map((r) => r.id),
  );
}

export async function documentFormOptions(ds: DataSource): Promise<DocumentFormOptions> {
  const clients = (await ds.query(
    `SELECT c.id, c."clientNo", (${NAME_SQL}) AS name, c."addressLine", c.city
       FROM clients c WHERE c."deletedAt" IS NULL ORDER BY name`,
  )) as {
    id: string;
    clientNo: string;
    name: string;
    addressLine: string | null;
    city: string | null;
  }[];
  const sites = (await ds.query(
    `SELECT id, "siteNo", name, "clientId" FROM sites WHERE "deletedAt" IS NULL ORDER BY "siteNo" DESC`,
  )) as { id: string; siteNo: string; name: string; clientId: string }[];
  const profile = await getCompanyProfile(ds);
  return {
    clients: clients.map((c) => ({
      value: c.id,
      label: `${c.name} · ${c.clientNo}`,
      toBlock: clientToBlock(c),
    })),
    sites: sites.map((s) => ({
      value: s.id,
      label: `${s.siteNo} · ${s.name}`,
      clientId: s.clientId,
    })),
    defaultTerms: profile?.defaultTerms ?? null,
  };
}

// ---------- PDF ----------

export interface DocumentPdfData {
  id: string;
  type: DocumentType;
  status: DocumentStatus;
  view: DocumentView;
  letterhead: Letterhead;
  logo: { data: Buffer; format: 'png' | 'jpg' } | null;
  fileName: string;
}

/** The app's own logo mark, printed when no logo was uploaded to the letterhead. */
async function builtInLogo(): Promise<DocumentPdfData['logo']> {
  try {
    const data = await readFile(path.join(process.cwd(), 'public', 'brand', 'mark.png'));
    return { data, format: 'png' };
  } catch {
    return null;
  }
}

async function loadLogo(ds: DataSource, fileId: string | null): Promise<DocumentPdfData['logo']> {
  if (!fileId) return builtInLogo();
  const file = await ds.getRepository(StoredFile).findOne({ where: { id: fileId } });
  if (!file) return builtInLogo();
  try {
    const data = await storage().get(file.storageKey);
    return { data, format: file.mimeType === 'image/png' ? 'png' : 'jpg' };
  } catch (err) {
    // A missing file is expected (e.g. a fresh S3 bucket); anything else, like a bad S3 key, is logged.
    if (!(err instanceof MissingFileError)) console.error('[pdf] letterhead logo read failed', err);
    return builtInLogo();
  }
}

export async function documentForPdf(ds: DataSource, id: string): Promise<DocumentPdfData | null> {
  const d = await getDocument(ds, id);
  if (!d) return null;
  const issued = d.status !== 'DRAFT';
  const row = issued
    ? await ds
        .getRepository(SalesDocument)
        .findOne({ where: { id }, select: { id: true, letterhead: true, logoFileId: true } })
    : null;
  const profile = (await getCompanyProfile(ds)) ?? FALLBACK_LETTERHEAD;
  const letterhead = row?.letterhead ?? toLetterhead(profile);
  const logoId = issued ? (row?.logoFileId ?? null) : profile.logoFileId;
  return {
    id: d.id,
    type: d.type,
    status: d.status,
    view: documentView(d),
    letterhead,
    logo: await loadLogo(ds, logoId),
    fileName: documentFileName(d.number, d.revision, d.id),
  };
}
