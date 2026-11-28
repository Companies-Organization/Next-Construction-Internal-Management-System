/**
 * Payment requests from clients: approve makes one normal receipt, never twice, never more than
 * is owed; reject needs a reason (test database only).
 */
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { siteSchema } from '@/lib/validation/site';
import { submitPaymentRequestSchema } from '@/lib/validation/payment-request';
import { openTestDb } from '@/test/db';
import { addFile, dropFixture, makeFixture, type PortalFixture } from '@/test/portal-fixture';
import {
  approvePaymentRequest,
  listPaymentRequests,
  rejectPaymentRequest,
  submitPaymentRequest,
} from './payment-request.service';
import { getPortalSite } from './portal.service';
import { updateSite, voidPayment } from './site.service';

let ds: DataSource;
let f: PortalFixture;

async function send(
  amount: string,
  siteId = f.siteA1,
  target = '',
  extra: Record<string, string> = {},
) {
  const slip = await addFile(ds, f.userA.id);
  f.fileIds.push(slip);
  const { id } = await submitPaymentRequest(
    ds,
    f.clientA,
    submitPaymentRequestSchema.parse({
      siteId,
      target,
      paymentDate: '2026-01-10',
      amount,
      method: 'BANK_TRANSFER',
      referenceNo: 'TXN-1',
      note: '',
      slipFileId: slip,
      ...extra,
    }),
    f.userA.actor,
  );
  return { id, slip };
}

const approve = (id: string, over: { stageId?: string | null; variationId?: string | null } = {}) =>
  approvePaymentRequest(ds, { id, stageId: null, variationId: null, ...over }, f.admin);

const requestRow = async (id: string) =>
  (
    (await ds.query(`SELECT * FROM client_payment_requests WHERE id = $1`, [id])) as Record<
      string,
      unknown
    >[]
  )[0]!;

const paymentsFor = async (siteId: string) =>
  (await ds.query(`SELECT * FROM client_payments WHERE "siteId" = $1 AND "deletedAt" IS NULL`, [
    siteId,
  ])) as Record<string, unknown>[];

beforeAll(async () => {
  ds = await openTestDb();
  f = await makeFixture(ds);
});
afterAll(async () => {
  await dropFixture(ds, f);
  await ds.destroy();
});

describe('submit', () => {
  it('stores a SUBMITTED request with the slip, the client and the site', async () => {
    const { id, slip } = await send('5000');
    expect(await requestRow(id)).toMatchObject({
      status: 'SUBMITTED',
      amount: '5000.00',
      clientId: f.clientA,
      siteId: f.siteA1,
      slipFileId: slip,
      paymentId: null,
    });
    const pending = await listPaymentRequests(ds, {
      pageIndex: 0,
      pageSize: 100,
      columnFilters: [{ id: 'status', value: ['SUBMITTED'] }],
    });
    expect(pending.rows.some((r) => r.id === id)).toBe(true);
    expect(pending.rows.every((r) => r.status === 'SUBMITTED')).toBe(true);
  });

  it('refuses more than the site still owes', async () => {
    await expect(send('1000000.01', f.siteA2)).rejects.toMatchObject({
      fieldErrors: { amount: expect.any(Array) },
    });
  });

  it('refuses a stage of another site', async () => {
    await expect(send('100', f.siteA2, `stage:${f.stageAdvance}`)).rejects.toMatchObject({
      fieldErrors: { target: expect.any(Array) },
    });
  });
});

describe('approve', () => {
  it('makes one RCPT payment, marks the request APPROVED and links the payment', async () => {
    const { id, slip } = await send('7000.50', f.siteA2);
    const out = await approve(id);
    expect(out.receiptNo).toMatch(/^RCPT-\d{5}$/);
    const payments = await paymentsFor(f.siteA2);
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({
      id: out.paymentId,
      receiptNo: out.receiptNo,
      amount: '7000.50',
      status: 'RECORDED',
      clientId: f.clientA,
      slipFileId: slip,
      method: 'BANK_TRANSFER',
      referenceNo: 'TXN-1',
    });
    const row = await requestRow(id);
    expect(row).toMatchObject({ status: 'APPROVED', paymentId: out.paymentId });
    expect(row.reviewedAt).toBeInstanceOf(Date);
  });

  it('lets the admin change the stage while approving', async () => {
    const { id } = await send('1000', f.siteA1);
    const out = await approve(id, { stageId: f.stageFinal });
    const [p] = (await ds.query(`SELECT "stageId" FROM client_payments WHERE id = $1`, [
      out.paymentId,
    ])) as { stageId: string }[];
    expect(p!.stageId).toBe(f.stageFinal);
    expect((await requestRow(id)).stageId).toBe(f.stageFinal);
  });

  it('twice at the same moment makes one payment only', async () => {
    const { id } = await send('2000.00', f.siteA1);
    const before = (await paymentsFor(f.siteA1)).length;
    const results = await Promise.allSettled([approve(id), approve(id), approve(id)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(2);
    expect((await paymentsFor(f.siteA1)).length).toBe(before + 1);
    await expect(approve(id)).rejects.toThrow(/already/i);
  });

  it('is refused above what is outstanding, and the request stays SUBMITTED', async () => {
    // Both fit while nothing else is paid; after the first is approved the second no longer does.
    const first = await send('900000', f.siteA2);
    const second = await send('900000', f.siteA2);
    await approve(first.id);
    await expect(approve(second.id)).rejects.toMatchObject({
      fieldErrors: { amount: expect.any(Array) },
    });
    const row = await requestRow(second.id);
    expect(row.status).toBe('SUBMITTED');
    expect(row.paymentId).toBeNull();
  });

  it('is refused above the balance of the chosen stage', async () => {
    const full = await send('400000', f.siteA1);
    await approve(full.id, { stageId: f.stageAdvance });
    const extra = await send('1', f.siteA1);
    await expect(approve(extra.id, { stageId: f.stageAdvance })).rejects.toMatchObject({
      fieldErrors: { amount: expect.any(Array) },
    });
    expect((await requestRow(extra.id)).status).toBe('SUBMITTED');
  });
});

describe('reject', () => {
  it('sets REJECTED with the reason; it cannot be approved afterwards', async () => {
    const { id } = await send('300', f.siteA2);
    await rejectPaymentRequest(ds, { id, reason: 'Slip is not readable' }, f.admin);
    expect(await requestRow(id)).toMatchObject({
      status: 'REJECTED',
      rejectReason: 'Slip is not readable',
      paymentId: null,
    });
    await expect(approve(id)).rejects.toThrow(/already/i);
    await expect(rejectPaymentRequest(ds, { id, reason: 'again please' }, f.admin)).rejects.toThrow(
      /already/i,
    );
  });

  it('the client sees the reason and can send a new request', async () => {
    const { id } = await send('310', f.siteA2);
    await rejectPaymentRequest(ds, { id, reason: 'Wrong amount' }, f.admin);
    const site = await getPortalSite(ds, f.clientA, f.siteA2);
    expect(site!.requests.find((r) => r.id === id)).toMatchObject({
      status: 'REJECTED',
      rejectReason: 'Wrong amount',
    });
    await expect(send('310', f.siteA2)).resolves.toBeTruthy();
  });
});

describe('voiding the payment later', () => {
  it('keeps the request APPROVED and shows the payment as voided to the client', async () => {
    const { id } = await send('150', f.siteA2);
    const out = await approve(id);
    await voidPayment(ds, out.paymentId, 'Cheque bounced', f.admin);
    expect((await requestRow(id)).status).toBe('APPROVED');
    const site = await getPortalSite(ds, f.clientA, f.siteA2);
    expect(site!.requests.find((r) => r.id === id)).toMatchObject({
      status: 'APPROVED',
      receiptNo: out.receiptNo,
      paymentVoided: true,
    });
  });
});

describe('cheque requests', () => {
  it('approve records the cheque number, bank and date on the payment', async () => {
    const { id } = await send('500', f.siteA2, '', {
      method: 'CHEQUE',
      chequeNo: '000777',
      chequeBank: 'BOC',
      chequeDate: '2026-01-09',
    });
    const out = await approve(id);
    const [p] = (await ds.query(
      `SELECT "chequeNo", "chequeBank", "chequeDate"::text AS "chequeDate", method
         FROM client_payments WHERE id = $1`,
      [out.paymentId],
    )) as Record<string, string>[];
    expect(p).toMatchObject({
      chequeNo: '000777',
      chequeBank: 'BOC',
      chequeDate: '2026-01-09',
      method: 'CHEQUE',
    });
  });

  it('the database refuses a cheque request without cheque details', async () => {
    const slip = await addFile(ds, f.userA.id);
    f.fileIds.push(slip);
    await expect(
      ds.query(
        `INSERT INTO client_payment_requests ("siteId", "clientId", amount, "paymentDate", method, "slipFileId")
         VALUES ($1, $2, 1, '2026-01-01', 'CHEQUE', $3)`,
        [f.siteA2, f.clientA, slip],
      ),
    ).rejects.toThrow(/CHK_payment_requests_cheque/);
  });
});

describe('one slip, one request', () => {
  it('two requests at the same moment with the same slip: only one is saved', async () => {
    const slip = await addFile(ds, f.userA.id);
    f.fileIds.push(slip);
    const data = submitPaymentRequestSchema.parse({
      siteId: f.siteA2,
      target: '',
      paymentDate: '2026-01-10',
      amount: '10',
      method: 'CASH',
      referenceNo: '',
      note: '',
      slipFileId: slip,
    });
    const results = await Promise.allSettled([
      submitPaymentRequest(ds, f.clientA, data, f.userA.actor),
      submitPaymentRequest(ds, f.clientA, data, f.userA.actor),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const lost = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(lost.reason).toMatchObject({ fieldErrors: { slipFileId: expect.any(Array) } });
  });
});

describe('the site changes client', () => {
  it('is refused in the site form while a request exists', async () => {
    const { id } = await send('20', f.siteA2);
    const [row] = (await ds.query(
      `SELECT "workTypeId", "contractTypeId" FROM sites WHERE id = $1`,
      [f.siteA2],
    )) as { workTypeId: string; contractTypeId: string }[];
    await expect(
      updateSite(
        ds,
        f.siteA2,
        siteSchema.parse({
          name: `Site A2 ${f.tag}`,
          clientId: f.clientB,
          workTypeId: row!.workTypeId,
          contractTypeId: row!.contractTypeId,
          status: 'IN_PROGRESS',
          addressLine: '1 Test Road',
          city: 'Kandy',
          district: 'Kandy',
          province: 'Central',
          startDate: '2026-01-01',
          contractValue: '1000000',
        }),
        f.admin,
      ),
    ).rejects.toMatchObject({ fieldErrors: { clientId: expect.any(Array) } });
    expect((await requestRow(id)).status).toBe('SUBMITTED');
  });

  it('approve refuses when the site no longer belongs to the requesting client', async () => {
    const { id } = await send('30', f.siteA2);
    await ds.query(`UPDATE sites SET "clientId" = $2 WHERE id = $1`, [f.siteA2, f.clientB]);
    try {
      await expect(approve(id)).rejects.toThrow(/another client/);
      expect((await requestRow(id)).status).toBe('SUBMITTED');
    } finally {
      await ds.query(`UPDATE sites SET "clientId" = $2 WHERE id = $1`, [f.siteA2, f.clientA]);
    }
  });
});
