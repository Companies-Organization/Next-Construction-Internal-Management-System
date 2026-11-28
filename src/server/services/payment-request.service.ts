import 'server-only';
import type { DataSource, EntityManager } from 'typeorm';
import { formatLkr } from '@/lib/money';
import {
  MAX_PENDING_PER_SITE,
  PAYMENT_REQUEST_STATUSES,
  type PaymentRequestStatus,
} from '@/lib/payment-requests';
import type { PaymentMethod } from '@/lib/sites';
import { cmpMoney } from '@/lib/site-money';
import { t } from '@/lib/strings/en';
import type {
  SubmitPaymentRequestData,
  approvePaymentRequestSchema,
  rejectPaymentRequestSchema,
} from '@/lib/validation/payment-request';
import type { z } from 'zod';
import { listQuerySchema, type ListQuery, type ListResult } from '@/lib/validation/list-query';
import { AppError } from '@/server/auth/errors';
import { recordAudit } from './audit.service';
import { filterValues, likePattern } from './list-helpers';
import { payTargets, type PayTarget } from './portal.service';
import { getSite, recordPaymentTx, siteOutstanding } from './site.service';
import type { Actor } from './types';

const E = t.paymentRequests.errors;
const FIX = t.paymentRequests.fixFields;

// ---------- Client sends a request ----------

/**
 * Saves a payment request from a client. Nothing is paid yet: the admin approves it later.
 * `clientId` is the signed-in client's own id; a site that is not theirs is "not found".
 */
export async function submitPaymentRequest(
  ds: DataSource,
  clientId: string,
  input: SubmitPaymentRequestData,
  actor: Actor,
): Promise<{ id: string }> {
  return ds.transaction(async (em) => {
    const own = (await em.query(
      `SELECT id FROM sites WHERE id = $1 AND "clientId" = $2 AND "deletedAt" IS NULL`,
      [input.siteId, clientId],
    )) as unknown[];
    if (!own.length) throw new AppError(E.siteNotFound);

    const outstanding = (await siteOutstanding(em, input.siteId)) ?? '0.00';
    if (cmpMoney(input.amount, outstanding) > 0) {
      throw new AppError(FIX, {
        amount: [
          cmpMoney(outstanding, '0') <= 0
            ? E.nothingOutstanding
            : E.moreThanOutstanding(outstanding),
        ],
      });
    }

    if (input.stageId) {
      const ok = (await em.query(
        `SELECT 1 FROM site_payment_stages WHERE id = $1 AND "siteId" = $2`,
        [input.stageId, input.siteId],
      )) as unknown[];
      if (!ok.length) throw new AppError(FIX, { target: [E.chooseTarget] });
    }
    if (input.variationId) {
      const ok = (await em.query(
        `SELECT 1 FROM site_variations WHERE id = $1 AND "siteId" = $2 AND "deletedAt" IS NULL`,
        [input.variationId, input.siteId],
      )) as unknown[];
      if (!ok.length) throw new AppError(FIX, { target: [E.chooseTarget] });
    }

    // The slip must be a payment slip this user uploaded and nobody has used yet. Without this a
    // client could attach another person's file to a request and then be allowed to read it.
    const slip = (await em.query(
      `SELECT 1 FROM stored_files f
        WHERE f.id = $1 AND f.purpose = 'PAYMENT_SLIP' AND f."createdBy" = $2
          AND NOT EXISTS (SELECT 1 FROM client_payment_requests r WHERE r."slipFileId" = f.id)`,
      [input.slipFileId, actor.id],
    )) as unknown[];
    if (!slip.length) throw new AppError(FIX, { slipFileId: [E.slipAgain] });

    const [{ n }] = (await em.query(
      `SELECT count(*)::int AS n FROM client_payment_requests
        WHERE "siteId" = $1 AND status = 'SUBMITTED' AND "deletedAt" IS NULL`,
      [input.siteId],
    )) as [{ n: number }];
    if (n >= MAX_PENDING_PER_SITE) throw new AppError(E.tooManyPending(MAX_PENDING_PER_SITE));

    const inserted = (await em
      .query(
        `INSERT INTO client_payment_requests
         ("siteId", "clientId", "stageId", "variationId", amount, "paymentDate", method,
          "referenceNo", note, "slipFileId", "chequeNo", "chequeBank", "chequeDate", status,
          "createdBy", "updatedBy")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $12, $13, $14, 'SUBMITTED', $11, $11)
       RETURNING id`,
        [
          input.siteId,
          clientId,
          input.stageId,
          input.variationId,
          input.amount,
          input.paymentDate,
          input.method,
          input.referenceNo,
          input.note,
          input.slipFileId,
          actor.id,
          input.chequeNo,
          input.chequeBank,
          input.chequeDate,
        ],
      )
      .catch((err: { code?: string; constraint?: string }) => {
        // Two requests at once with the same slip: the unique index lets only one in.
        if (err.code === '23505' && err.constraint === 'UQ_payment_requests_slip')
          throw new AppError(FIX, { slipFileId: [E.slipAgain] });
        throw err;
      })) as [{ id: string }];
    const [{ id }] = inserted;
    await recordAudit(em, actor, {
      entityType: 'ClientPaymentRequest',
      entityId: id,
      action: 'CREATE',
      newValue: {
        siteId: input.siteId,
        amount: input.amount,
        date: input.paymentDate,
        method: input.method,
        slipFileId: input.slipFileId,
      },
    });
    return { id };
  });
}

// ---------- Admin reads ----------

export interface PaymentRequestRow {
  id: string;
  siteId: string;
  siteNo: string;
  siteName: string;
  clientId: string;
  clientNo: string;
  clientName: string;
  amount: string;
  paymentDate: string;
  method: PaymentMethod;
  referenceNo: string | null;
  chequeNo: string | null;
  chequeBank: string | null;
  chequeDate: string | null;
  note: string | null;
  slipFileId: string;
  stageId: string | null;
  variationId: string | null;
  forLabel: string | null;
  status: PaymentRequestStatus;
  rejectReason: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  receiptNo: string | null;
  createdAt: string;
  submittedByName: string | null;
  /** Only for requests still waiting: what the admin may pick, and what the site still owes. */
  outstanding: string | null;
  targets: PayTarget[];
}

interface RawRow extends Omit<
  PaymentRequestRow,
  'reviewedAt' | 'createdAt' | 'outstanding' | 'targets'
> {
  reviewedAt: Date | null;
  createdAt: Date;
}

const SORTABLE: Record<string, string> = {
  createdAt: 'r."createdAt"',
  amount: 'r.amount',
  paymentDate: 'r."paymentDate"',
  clientName: '"clientName"',
  siteNo: 's."siteNo"',
};

/** One page of payment requests: waiting ones first (oldest first), then the rest, newest first. */
export async function listPaymentRequests(
  ds: DataSource,
  raw: ListQuery,
): Promise<ListResult<PaymentRequestRow>> {
  const q = listQuerySchema.parse(raw);
  const params: unknown[] = [t.portal.extraWorkPrefix];
  // $1 (the extra-work label) is only used in the SELECT list; naming it here keeps the count valid.
  const where = [`r."deletedAt" IS NULL`, `$1::text IS NOT NULL`];
  const statuses = filterValues(q, 'status').filter((v) =>
    (PAYMENT_REQUEST_STATUSES as readonly string[]).includes(v),
  );
  if (statuses.length) {
    params.push(statuses);
    where.push(`r.status::text = ANY($${params.length})`);
  }
  if (q.globalFilter) {
    params.push(likePattern(q.globalFilter));
    const n = `$${params.length}`;
    where.push(
      `(c."companyName" ILIKE ${n} OR c."firstName" || ' ' || c."lastName" ILIKE ${n}
        OR c."clientNo" ILIKE ${n} OR s."siteNo" ILIKE ${n} OR s.name ILIKE ${n}
        OR r."referenceNo" ILIKE ${n})`,
    );
  }
  const sorts = q.sorting
    .filter((x) => SORTABLE[x.id])
    .map((x) => `${SORTABLE[x.id]} ${x.desc ? 'DESC' : 'ASC'}`);
  const order = sorts.length
    ? sorts.join(', ')
    : `(r.status = 'SUBMITTED') DESC,
       CASE WHEN r.status = 'SUBMITTED' THEN r."createdAt" END ASC, r."createdAt" DESC`;
  const from = `FROM client_payment_requests r
       JOIN sites s ON s.id = r."siteId"
       JOIN clients c ON c.id = r."clientId"
       LEFT JOIN client_payments p ON p.id = r."paymentId"
       LEFT JOIN site_payment_stages st ON st.id = r."stageId"
       LEFT JOIN site_variations v ON v.id = r."variationId"
       LEFT JOIN users u ON u.id = r."createdBy"
      WHERE ${where.join(' AND ')}`;

  const [{ n: total }] = (await ds.query(`SELECT count(*)::int AS n ${from}`, params)) as [
    { n: number },
  ];
  params.push(q.pageSize, q.pageIndex * q.pageSize);
  const rows = (await ds.query(
    `SELECT r.id, r."siteId", s."siteNo", s.name AS "siteName",
            r."clientId", c."clientNo",
            COALESCE(c."companyName", c."firstName" || ' ' || c."lastName") AS "clientName",
            r.amount::text AS amount, r."paymentDate"::text AS "paymentDate", r.method,
            r."referenceNo", r."chequeNo", r."chequeBank", r."chequeDate"::text AS "chequeDate",
            r.note, r."slipFileId", r."stageId", r."variationId",
            COALESCE(st.name, CASE WHEN v.id IS NOT NULL THEN $1 || v.description END) AS "forLabel",
            r.status, r."rejectReason", r."reviewedByName", r."reviewedAt", p."receiptNo",
            r."createdAt", u."fullName" AS "submittedByName"
       ${from}
      ORDER BY ${order}
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  )) as RawRow[];

  const waiting = [...new Set(rows.filter((r) => r.status === 'SUBMITTED').map((r) => r.siteId))];
  const sites = new Map(
    await Promise.all(waiting.map(async (id) => [id, await getSite(ds, id)] as const)),
  );
  return {
    total,
    rows: rows.map((r) => {
      const site = r.status === 'SUBMITTED' ? sites.get(r.siteId) : null;
      return {
        ...r,
        reviewedAt: r.reviewedAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
        outstanding: site?.totals.outstanding ?? null,
        targets: site ? payTargets(site) : [],
      };
    }),
  };
}

export async function countPendingRequests(ds: DataSource): Promise<number> {
  const [{ n }] = (await ds.query(
    `SELECT count(*)::int AS n FROM client_payment_requests
      WHERE status = 'SUBMITTED' AND "deletedAt" IS NULL`,
  )) as [{ n: number }];
  return n;
}

// ---------- Admin decides ----------

interface Locked {
  id: string;
  siteId: string;
  amount: string;
  paymentDate: string;
  method: PaymentMethod;
  referenceNo: string | null;
  note: string | null;
  slipFileId: string;
  clientId: string;
  chequeNo: string | null;
  chequeBank: string | null;
  chequeDate: string | null;
  status: PaymentRequestStatus;
}

/** The request row, locked: a second approve or reject waits here and then sees the new status. */
async function lockRequest(em: EntityManager, id: string): Promise<Locked> {
  const rows = (await em.query(
    `SELECT id, "siteId", amount::text AS amount, "paymentDate"::text AS "paymentDate", method,
            "referenceNo", note, "slipFileId", "clientId", "chequeNo", "chequeBank",
            "chequeDate"::text AS "chequeDate", status
       FROM client_payment_requests WHERE id = $1 AND "deletedAt" IS NULL FOR UPDATE`,
    [id],
  )) as Locked[];
  const row = rows[0];
  if (!row) throw new AppError(E.notFound);
  if (row.status !== 'SUBMITTED') throw new AppError(E.alreadyReviewed);
  return row;
}

/**
 * Approves a request: it becomes one normal client payment (RCPT-…) through the same rules as
 * a payment typed in by the admin, in the same transaction. If the rules refuse it (more than is
 * outstanding, or than the stage has left) nothing changes and the request stays waiting.
 */
export async function approvePaymentRequest(
  ds: DataSource,
  input: Pick<z.output<typeof approvePaymentRequestSchema>, 'id' | 'stageId' | 'variationId'>,
  actor: Actor,
): Promise<{ paymentId: string; receiptNo: string }> {
  return ds.transaction(async (em) => {
    const req = await lockRequest(em, input.id);
    // The site may not belong to the requesting client any more: never record their money (and
    // their slip) under someone else.
    const [site] = (await em.query(`SELECT "clientId" FROM sites WHERE id = $1`, [req.siteId])) as {
      clientId: string;
    }[];
    if (!site || site.clientId !== req.clientId) throw new AppError(E.clientChanged);
    const paid = await recordPaymentTx(
      em,
      {
        siteId: req.siteId,
        stageId: input.stageId,
        variationId: input.variationId,
        paymentDate: req.paymentDate,
        amount: req.amount,
        method: req.method,
        referenceNo: req.referenceNo,
        chequeNo: req.chequeNo,
        chequeBank: req.chequeBank,
        chequeDate: req.chequeDate,
        slipFileId: req.slipFileId,
        notes: req.note,
      },
      actor,
    );
    await em.query(
      `UPDATE client_payment_requests
          SET status = 'APPROVED', "paymentId" = $2, "stageId" = $3, "variationId" = $4,
              "reviewedAt" = now(), "reviewedBy" = $5, "reviewedByName" = $6,
              "updatedBy" = $5, "updatedAt" = now()
        WHERE id = $1`,
      [req.id, paid.id, input.stageId, input.variationId, actor.id, actor.fullName],
    );
    await recordAudit(em, actor, {
      entityType: 'ClientPaymentRequest',
      entityId: req.id,
      action: 'APPROVE',
      oldValue: { status: 'SUBMITTED' },
      newValue: { status: 'APPROVED', receiptNo: paid.receiptNo, amount: formatLkr(req.amount) },
    });
    return { paymentId: paid.id, receiptNo: paid.receiptNo };
  });
}

export async function rejectPaymentRequest(
  ds: DataSource,
  input: z.output<typeof rejectPaymentRequestSchema>,
  actor: Actor,
): Promise<void> {
  await ds.transaction(async (em) => {
    const req = await lockRequest(em, input.id);
    await em.query(
      `UPDATE client_payment_requests
          SET status = 'REJECTED', "rejectReason" = $2, "reviewedAt" = now(), "reviewedBy" = $3,
              "reviewedByName" = $4, "updatedBy" = $3, "updatedAt" = now()
        WHERE id = $1`,
      [req.id, input.reason, actor.id, actor.fullName],
    );
    await recordAudit(em, actor, {
      entityType: 'ClientPaymentRequest',
      entityId: req.id,
      action: 'REJECT',
      oldValue: { status: 'SUBMITTED' },
      newValue: { status: 'REJECTED', reason: input.reason },
    });
  });
}
