/**
 * Proposals, quotations and invoices against the real database: server totals, numbering,
 * revisions, void, convert, site figures, audit and the DB constraints (test database only).
 */
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { clientSchema } from '@/lib/validation/client';
import { siteSchema } from '@/lib/validation/site';
import { companyProfileSchema, documentSchema } from '@/lib/validation/document';
import { paymentSchema } from '@/lib/validation/site';
import { openTestDb } from '@/test/db';
import { addFile, dropFixture, makeFixture, type PortalFixture } from '@/test/portal-fixture';
import {
  convertToInvoice,
  deleteDraft,
  documentForPdf,
  getDocument,
  getDocumentHistory,
  issueDocument,
  listDocuments,
  reviseDocument,
  createDraft,
  updateDraft,
  voidDocument,
} from './document.service';
import { getCompanyProfile, saveCompanyProfile } from './company-profile.service';
import { createClient, deleteClient } from './client.service';
import { createSite, deleteSite, recordPayment, voidPayment } from './site.service';

let ds: DataSource;
let f: PortalFixture;
const docIds: string[] = [];
const extraClients: string[] = [];
const extraSites: string[] = [];

const LINES = [
  { description: 'Foundation', quantity: '2.5', unit: 'sq ft', rate: '1000.00' },
  { description: 'Walls', quantity: '3', unit: '', rate: '333.33' },
];

function input(over: Record<string, unknown> = {}) {
  return documentSchema.parse({
    type: 'QUOTATION',
    title: 'House at Kandy',
    clientId: f.clientA,
    siteId: '',
    toBlock: 'Mr A, Kandy',
    lines: LINES,
    discount: '500',
    vatPercent: '18',
    ...over,
  });
}

async function make(over: Record<string, unknown> = {}) {
  const { id } = await createDraft(ds, input(over), f.admin);
  docIds.push(id);
  return id;
}
async function made(over: Record<string, unknown> = {}) {
  const id = await make(over);
  await issueDocument(ds, id, f.admin);
  return id;
}
const row = async (id: string) =>
  (
    (await ds.query(`SELECT * FROM documents WHERE id = $1`, [id])) as Record<string, unknown>[]
  )[0]!;
const lastValue = async (seq: string) =>
  Number(
    ((await ds.query(`SELECT last_value FROM ${seq}`)) as { last_value: string }[])[0]!.last_value,
  );
const numberOf = async (id: string) =>
  Number(String(((await row(id)).number as string).split('-')[1]));
const auditOf = async (id: string) =>
  (await ds.query(
    `SELECT action FROM audit_logs WHERE "entityType" = 'Document' AND "entityId" = $1 ORDER BY "createdAt"`,
    [id],
  )) as { action: string }[];

beforeAll(async () => {
  ds = await openTestDb();
  f = await makeFixture(ds);
  await ds.query(`DELETE FROM company_profile`);
});
afterAll(async () => {
  await ds.query(
    `UPDATE documents SET "sourceDocumentId" = NULL, "previousRevisionId" = NULL WHERE id = ANY($1)`,
    [docIds],
  );
  await ds.query(`DELETE FROM document_lines WHERE "documentId" = ANY($1)`, [docIds]);
  await ds.query(`DELETE FROM documents WHERE id = ANY($1)`, [docIds]);
  await ds.query(`DELETE FROM audit_logs WHERE "entityId" = ANY($1)`, [docIds]);
  await ds.query(`DELETE FROM sites WHERE id = ANY($1)`, [extraSites]);
  await ds.query(`DELETE FROM client_phones WHERE "clientId" = ANY($1)`, [extraClients]);
  await ds.query(`DELETE FROM clients WHERE id = ANY($1)`, [extraClients]);
  await ds.query(`DELETE FROM audit_logs WHERE "entityId" = ANY($1)`, [
    [...extraSites, ...extraClients],
  ]);
  await ds.query(`DELETE FROM company_profile`);
  await ds.query(`DELETE FROM audit_logs WHERE "entityType" = 'CompanyProfile' AND "userId" = $1`, [
    f.admin.id,
  ]);
  await dropFixture(ds, f);
  await ds.destroy();
});

describe('draft', () => {
  it('stores server totals and ignores amounts sent by the browser', async () => {
    const forged = { ...input(), subtotal: '1.00', vatAmount: '1.00', total: '1.00' } as never;
    const { id } = await createDraft(ds, forged, f.admin);
    docIds.push(id);
    expect(await row(id)).toMatchObject({
      status: 'DRAFT',
      number: null,
      revision: 1,
      subtotal: '3499.99',
      discount: '500.00',
      vatPercent: '18.00',
      vatAmount: '540.00',
      total: '3539.99',
    });
    const lines = (await ds.query(
      `SELECT amount::text, position FROM document_lines WHERE "documentId" = $1 ORDER BY position`,
      [id],
    )) as { amount: string }[];
    expect(lines.map((l) => l.amount)).toEqual(['2500.00', '999.99']);
  });

  it('refuses a site of another client on that field', async () => {
    await expect(make({ siteId: f.siteB })).rejects.toMatchObject({
      fieldErrors: { siteId: expect.any(Array) },
    });
  });

  it('refuses a discount above the subtotal on that field', async () => {
    await expect(make({ discount: '3500' })).rejects.toMatchObject({
      fieldErrors: { discount: expect.any(Array) },
    });
  });

  it('fills the To block from the client when it is left empty', async () => {
    const id = await make({ toBlock: '' });
    expect(String((await row(id)).toBlock)).toContain('Client A');
  });

  it('updates a draft, then soft-deletes it; refuses both once issued', async () => {
    const id = await make();
    await updateDraft(ds, { ...input({ title: 'Changed', lines: [LINES[0]!] }), id }, f.admin);
    expect(await row(id)).toMatchObject({ title: 'Changed', subtotal: '2500.00' });
    expect((await getDocument(ds, id))!.lines).toHaveLength(1);
    await deleteDraft(ds, id, f.admin);
    expect((await row(id)).deletedAt).not.toBeNull();
    expect(await getDocument(ds, id)).toBeNull();

    const issued = await made();
    await expect(updateDraft(ds, { ...input(), id: issued }, f.admin)).rejects.toThrow();
    await expect(deleteDraft(ds, issued, f.admin)).rejects.toThrow();
    expect((await row(issued)).deletedAt).toBeNull();
  });
});

describe('issue', () => {
  it('gives the next QUO number, sets who and when, keeps the letterhead; issuing again is refused', async () => {
    await saveCompanyProfile(
      ds,
      companyProfileSchema.parse({ name: 'Letterhead One', phones: [], logoFileId: '' }),
      f.admin,
    );
    const before = await lastValue('quotation_no_seq');
    const id = await make();
    await issueDocument(ds, id, f.admin);
    const r = await row(id);
    expect(r.status).toBe('ISSUED');
    expect(String(r.number)).toMatch(/^QUO-\d{4,}$/);
    expect(await numberOf(id)).toBe(before + 1);
    expect(r.issuedAt).not.toBeNull();
    expect(r.issuedBy).toBe(f.admin.id);
    expect(r.issuedByName).toBe('Int Admin');
    expect(r.issueDate).not.toBeNull();
    expect(r.letterhead).toMatchObject({ name: 'Letterhead One' });
    await expect(issueDocument(ds, id, f.admin)).rejects.toThrow();
    expect(await lastValue('quotation_no_seq')).toBe(before + 1);
  });

  it('keeps the old letterhead on an issued document after the profile changes', async () => {
    const id = await made();
    await saveCompanyProfile(
      ds,
      companyProfileSchema.parse({ name: 'Letterhead Two', phones: [], logoFileId: '' }),
      f.admin,
    );
    expect((await row(id)).letterhead).toMatchObject({ name: 'Letterhead One' });
    const pdf = await documentForPdf(ds, id);
    expect(pdf!.letterhead.name).toBe('Letterhead One');
  });

  it('refuses a valid-until date that is before the issue date', async () => {
    const id = await make({ validUntil: '2020-01-01' });
    await expect(issueDocument(ds, id, f.admin)).rejects.toMatchObject({
      fieldErrors: { validUntil: expect.any(Array) },
    });
  });

  it('advances PRO, QUO and INV numbers independently', async () => {
    const p1 = await made({ type: 'PROPOSAL', lines: [], discount: '' });
    const q1 = await made();
    const i1 = await made({ type: 'INVOICE' });
    const p2 = await made({ type: 'PROPOSAL', lines: [], discount: '' });
    const q2 = await made();
    const i2 = await made({ type: 'INVOICE' });
    expect(String((await row(p1)).number)).toMatch(/^PRO-/);
    expect(String((await row(i1)).number)).toMatch(/^INV-/);
    expect(await numberOf(p2)).toBe((await numberOf(p1)) + 1);
    expect(await numberOf(q2)).toBe((await numberOf(q1)) + 1);
    expect(await numberOf(i2)).toBe((await numberOf(i1)) + 1);
  });

  it('with two issues at once, one wins and only one number is used', async () => {
    const id = await make();
    const before = await lastValue('quotation_no_seq');
    const results = await Promise.allSettled([
      issueDocument(ds, id, f.admin),
      issueDocument(ds, id, f.admin),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
    expect(await lastValue('quotation_no_seq')).toBe(before + 1);
  });

  it('refuses a quotation with no lines', async () => {
    const id = await make();
    await ds.query(`DELETE FROM document_lines WHERE "documentId" = $1`, [id]);
    await expect(issueDocument(ds, id, f.admin)).rejects.toMatchObject({
      fieldErrors: { lines: expect.any(Array) },
    });
  });
});

describe('revise', () => {
  it('copies the lines into a rev 2 draft with the same number; a second revise is refused', async () => {
    const id = await made();
    const { id: rev2 } = await reviseDocument(ds, id, f.admin);
    docIds.push(rev2);
    const a = await row(id);
    const b = await row(rev2);
    expect(a.status).toBe('ISSUED');
    expect(b).toMatchObject({
      status: 'DRAFT',
      revision: 2,
      number: a.number,
      previousRevisionId: id,
      total: a.total,
    });
    expect((await getDocument(ds, rev2))!.lines).toHaveLength(2);
    await expect(reviseDocument(ds, id, f.admin)).rejects.toThrow();
  });

  it('marks rev 1 SUPERSEDED when rev 2 is issued and takes no new number', async () => {
    const id = await made();
    const { id: rev2 } = await reviseDocument(ds, id, f.admin);
    docIds.push(rev2);
    const before = await lastValue('quotation_no_seq');
    await issueDocument(ds, rev2, f.admin);
    expect(await lastValue('quotation_no_seq')).toBe(before);
    expect((await row(id)).status).toBe('SUPERSEDED');
    expect((await auditOf(id)).map((x) => x.action)).toContain('SUPERSEDE');
    expect(await row(rev2)).toMatchObject({ status: 'ISSUED', number: (await row(id)).number });
    const pdf1 = await documentForPdf(ds, id);
    expect(pdf1!.view.watermark).toBe('SUPERSEDED');
    expect((await documentForPdf(ds, rev2))!.view.ref).toMatch(/Rev 2$/);
  });

  it('refuses to revise a draft, a superseded or a voided document', async () => {
    const draft = await make();
    await expect(reviseDocument(ds, draft, f.admin)).rejects.toThrow();
    const old = await made();
    const { id: rev2 } = await reviseDocument(ds, old, f.admin);
    docIds.push(rev2);
    await issueDocument(ds, rev2, f.admin);
    await expect(reviseDocument(ds, old, f.admin)).rejects.toThrow();
    const voided = await made();
    await voidDocument(ds, { id: voided, reason: 'Wrong client' }, f.admin);
    await expect(reviseDocument(ds, voided, f.admin)).rejects.toThrow();
  });
});

describe('void', () => {
  it('sets VOIDED with the reason; refuses a draft, a second void, and an open revision', async () => {
    const id = await made();
    await voidDocument(ds, { id, reason: 'Wrong client' }, f.admin);
    expect(await row(id)).toMatchObject({
      status: 'VOIDED',
      voidReason: 'Wrong client',
      voidedByName: 'Int Admin',
    });
    expect((await row(id)).voidedAt).not.toBeNull();
    expect((await documentForPdf(ds, id))!.view.watermark).toBe('VOID');
    await expect(voidDocument(ds, { id, reason: 'Again please' }, f.admin)).rejects.toThrow();

    const draft = await make();
    await expect(voidDocument(ds, { id: draft, reason: 'Not issued' }, f.admin)).rejects.toThrow();

    const withRevision = await made();
    const { id: rev2 } = await reviseDocument(ds, withRevision, f.admin);
    docIds.push(rev2);
    await expect(
      voidDocument(ds, { id: withRevision, reason: 'Open draft' }, f.admin),
    ).rejects.toMatchObject({ message: expect.stringContaining('draft revision') });
    expect((await row(withRevision)).status).toBe('ISSUED');
  });
});

describe('convert', () => {
  it('copies lines, client and site into a draft INVOICE linked to the quotation', async () => {
    const q = await made({ siteId: f.siteA1 });
    const { id: inv } = await convertToInvoice(ds, q, f.admin);
    docIds.push(inv);
    expect(await row(inv)).toMatchObject({
      type: 'INVOICE',
      status: 'DRAFT',
      number: null,
      clientId: f.clientA,
      siteId: f.siteA1,
      sourceDocumentId: q,
      discount: '500.00',
      vatPercent: '18.00',
      total: '3539.99',
    });
    expect((await getDocument(ds, inv))!.lines.map((l) => l.amount)).toEqual(['2500.00', '999.99']);
    expect((await getDocument(ds, q))!.convertedTo?.id).toBe(inv);
  });

  it('refuses a proposal, an invoice, a draft and a superseded quotation', async () => {
    await expect(
      convertToInvoice(ds, await made({ type: 'PROPOSAL', lines: [], discount: '' }), f.admin),
    ).rejects.toThrow();
    await expect(convertToInvoice(ds, await made({ type: 'INVOICE' }), f.admin)).rejects.toThrow();
    await expect(convertToInvoice(ds, await make(), f.admin)).rejects.toThrow();
    const old = await made();
    const { id: rev2 } = await reviseDocument(ds, old, f.admin);
    docIds.push(rev2);
    await issueDocument(ds, rev2, f.admin);
    await expect(convertToInvoice(ds, old, f.admin)).rejects.toThrow();
  });

  it('refuses a second convert until the first invoice is gone', async () => {
    const q = await made();
    const { id: inv } = await convertToInvoice(ds, q, f.admin);
    docIds.push(inv);
    await expect(convertToInvoice(ds, q, f.admin)).rejects.toThrow();
    await deleteDraft(ds, inv, f.admin);
    const { id: again } = await convertToInvoice(ds, q, f.admin);
    docIds.push(again);
    await issueDocument(ds, again, f.admin);
    await expect(convertToInvoice(ds, q, f.admin)).rejects.toThrow();
    await voidDocument(ds, { id: again, reason: 'Made in error' }, f.admin);
    const { id: third } = await convertToInvoice(ds, q, f.admin);
    docIds.push(third);
    expect((await row(third)).sourceDocumentId).toBe(q);
  });
});

describe('invoice site figures', () => {
  it('counts RECORDED payments only; balance is contract plus extra work minus received', async () => {
    const pay = async (amount: string) =>
      recordPayment(
        ds,
        paymentSchema.parse({
          siteId: f.siteA1,
          target: '',
          paymentDate: '2026-01-10',
          amount,
          method: 'CASH',
        }),
        f.admin,
      );
    const p1 = await pay('300000');
    const p2 = await pay('50000');
    const inv = await made({ type: 'INVOICE', siteId: f.siteA1 });
    let pdf = (await documentForPdf(ds, inv))!;
    expect(pdf.view.siteFigures).toMatchObject({
      received: 'Rs 350,000.00',
      balance: 'Rs 650,000.00',
    });
    await voidPayment(ds, p2.id, 'Entered by mistake', f.admin);
    pdf = (await documentForPdf(ds, inv))!;
    expect(pdf.view.siteFigures).toMatchObject({
      received: 'Rs 300,000.00',
      balance: 'Rs 700,000.00',
    });
    expect((await getDocument(ds, inv))!.site).toMatchObject({ received: '300000.00' });
    void p1;
    const quote = await made({ siteId: f.siteA1 });
    expect((await documentForPdf(ds, quote))!.view.siteFigures).toBeNull();
  });
});

describe('audit, list and constraints', () => {
  it('writes an audit row for each write', async () => {
    const id = await make();
    await updateDraft(ds, { ...input({ title: 'Edited' }), id }, f.admin);
    await issueDocument(ds, id, f.admin);
    const { id: rev2 } = await reviseDocument(ds, id, f.admin);
    docIds.push(rev2);
    await voidDocument(ds, { id, reason: 'Superseded plan' }, f.admin).catch(() => undefined);
    const gone = await make();
    await deleteDraft(ds, gone, f.admin);
    const q = await made();
    const { id: inv } = await convertToInvoice(ds, q, f.admin);
    docIds.push(inv);

    expect((await auditOf(id)).map((a) => a.action)).toEqual([
      'CREATE',
      'UPDATE',
      'ISSUE',
      'REVISE',
    ]);
    expect((await auditOf(rev2)).map((a) => a.action)).toEqual(['CREATE']);
    expect((await auditOf(gone)).map((a) => a.action)).toEqual(['CREATE', 'DELETE']);
    expect((await auditOf(q)).map((a) => a.action)).toEqual(['CREATE', 'ISSUE', 'CONVERT']);
    expect((await auditOf(inv)).map((a) => a.action)).toEqual(['CREATE']);

    const v = await made();
    await voidDocument(ds, { id: v, reason: 'Wrong client' }, f.admin);
    expect((await auditOf(v)).map((a) => a.action)).toEqual(['CREATE', 'ISSUE', 'VOID']);
    const chain = await getDocumentHistory(ds, id);
    expect(chain.map((h) => h.action)).toContain('CREATE');
    expect(chain.some((h) => h.action === 'ISSUE')).toBe(true);
  });

  it('lists with filters', async () => {
    const id = await made({ type: 'PROPOSAL', lines: [], discount: '', title: 'ZZ List proposal' });
    const res = await listDocuments(ds, {
      pageIndex: 0,
      pageSize: 50,
      sorting: [],
      globalFilter: 'ZZ List',
      columnFilters: [
        { id: 'type', value: ['PROPOSAL'] },
        { id: 'status', value: ['ISSUED'] },
        { id: 'clientId', value: [f.clientA] },
      ],
    });
    expect(res.rows.map((r) => r.id)).toEqual([id]);
    expect(res.rows[0]).toMatchObject({ total: '0.00', type: 'PROPOSAL', status: 'ISSUED' });
    const none = await listDocuments(ds, {
      pageIndex: 0,
      pageSize: 50,
      sorting: [],
      globalFilter: 'ZZ List',
      columnFilters: [{ id: 'type', value: ['INVOICE'] }],
    });
    expect(none.rows).toHaveLength(0);
  });

  it('holds the money and status rules in the database', async () => {
    const id = await make();
    const bad = (set: string) => ds.query(`UPDATE documents SET ${set} WHERE id = $1`, [id]);
    await expect(bad(`total = -1`)).rejects.toThrow();
    await expect(bad(`discount = subtotal + 1`)).rejects.toThrow();
    await expect(bad(`"vatPercent" = 100.5`)).rejects.toThrow();
    await expect(bad(`status = 'VOIDED'`)).rejects.toThrow();
    await expect(bad(`status = 'ISSUED'`)).rejects.toThrow();
    const a = await made();
    const b = await made();
    await expect(
      ds.query(
        `UPDATE documents SET number = (SELECT number FROM documents WHERE id = $1) WHERE id = $2`,
        [a, b],
      ),
    ).rejects.toThrow();
    const { id: rev2 } = await reviseDocument(ds, a, f.admin);
    docIds.push(rev2);
    await expect(
      ds.query(
        `UPDATE documents SET status = 'ISSUED', "issuedAt" = now(), "issueDate" = '2026-01-01' WHERE id = $1`,
        [rev2],
      ),
    ).rejects.toThrow();
  });
});

describe('company profile', () => {
  it('upserts one row; a logo of another purpose is refused on logoFileId', async () => {
    await ds.query(`DELETE FROM company_profile`);
    const countAudits = async () =>
      (
        (await ds.query(
          `SELECT count(*)::int AS n FROM audit_logs WHERE "entityType" = 'CompanyProfile' AND "userId" = $1`,
          [f.admin.id],
        )) as { n: number }[]
      )[0]!.n;
    const auditsBefore = await countAudits();
    await saveCompanyProfile(
      ds,
      companyProfileSchema.parse({ name: 'First', phones: [], logoFileId: '' }),
      f.admin,
    );
    await saveCompanyProfile(
      ds,
      companyProfileSchema.parse({ name: 'Second', phones: [], logoFileId: '' }),
      f.admin,
    );
    const rows = (await ds.query(`SELECT name FROM company_profile`)) as { name: string }[];
    expect(rows).toEqual([{ name: 'Second' }]);
    expect((await getCompanyProfile(ds))!.name).toBe('Second');

    const wrong = await addFile(ds, f.admin.id, 'PAYMENT_SLIP');
    f.fileIds.push(wrong);
    await expect(
      saveCompanyProfile(
        ds,
        companyProfileSchema.parse({ name: 'Third', phones: [], logoFileId: wrong }),
        f.admin,
      ),
    ).rejects.toMatchObject({ fieldErrors: { logoFileId: expect.any(Array) } });

    const logo = await addFile(ds, f.admin.id, 'LETTERHEAD_LOGO');
    f.fileIds.push(logo);
    await saveCompanyProfile(
      ds,
      companyProfileSchema.parse({ name: 'Fourth', phones: [], logoFileId: logo }),
      f.admin,
    );
    expect((await getCompanyProfile(ds))!.logoFileId).toBe(logo);
    await ds.query(`UPDATE company_profile SET "logoFileId" = NULL`);
    expect((await countAudits()) - auditsBefore).toBe(3);
  });
});

describe('deleting a client or site that has documents', () => {
  const newClient = async (name: string) => {
    const { id } = await createClient(
      ds,
      clientSchema.parse({
        clientType: 'COMPANY',
        companyName: `ZZ Co ${name} ${f.tag}`,
        firstName: 'Doc',
        lastName: name,
        origin: 'LOCAL',
        countryCode: 'LK',
        phones: [{ number: '077 123 4567', label: 'MOBILE', isPrimary: true }],
        emails: [],
        addressLine: '1 Test Road',
        city: 'Kandy',
        district: 'Kandy',
        province: 'Central',
        status: 'ACTIVE',
      }),
      f.admin,
    );
    extraClients.push(id);
    return id;
  };
  const newSite = async (clientId: string, name: string) => {
    const [ids] = (await ds.query(
      `SELECT "workTypeId", "contractTypeId" FROM sites WHERE id = $1`,
      [f.siteA2],
    )) as { workTypeId: string; contractTypeId: string }[];
    const { id } = await createSite(
      ds,
      siteSchema.parse({
        name: `ZZ ${name} ${f.tag}`,
        clientId,
        ...ids,
        status: 'IN_PROGRESS',
        addressLine: '1 Test Road',
        city: 'Kandy',
        district: 'Kandy',
        province: 'Central',
        startDate: '2026-01-01',
        contractValue: '1000',
      }),
      f.admin,
    );
    extraSites.push(id);
    return id;
  };
  const deleted = async (table: string, id: string) =>
    (
      (await ds.query(`SELECT "deletedAt" FROM ${table} WHERE id = $1`, [id])) as {
        deletedAt: Date | null;
      }[]
    )[0]!.deletedAt !== null;

  it('lets a client with only a draft be deleted, and refuses one with an issued document', async () => {
    const withDraft = await newClient('Draft');
    await make({ clientId: withDraft, toBlock: '' });
    await deleteClient(ds, withDraft, f.admin);
    expect(await deleted('clients', withDraft)).toBe(true);

    const withIssued = await newClient('Issued');
    const id = await made({ clientId: withIssued, toBlock: '' });
    await expect(deleteClient(ds, withIssued, f.admin)).rejects.toThrow(/issued documents/);
    await voidDocument(ds, { id, reason: 'Wrong client' }, f.admin);
    await expect(deleteClient(ds, withIssued, f.admin)).rejects.toThrow(/issued documents/);
    expect(await deleted('clients', withIssued)).toBe(false);
  });

  it('lets a site with only a draft be deleted, and refuses one with an issued document', async () => {
    const client = await newClient('Sites');
    const withDraft = await newSite(client, 'draft');
    await make({ clientId: client, siteId: withDraft });
    await deleteSite(ds, withDraft, f.admin);
    expect(await deleted('sites', withDraft)).toBe(true);

    const withIssued = await newSite(client, 'issued');
    const id = await made({ clientId: client, siteId: withIssued });
    await expect(deleteSite(ds, withIssued, f.admin)).rejects.toThrow(/issued documents/);
    const { id: rev2 } = await reviseDocument(ds, id, f.admin);
    docIds.push(rev2);
    await issueDocument(ds, rev2, f.admin);
    await expect(deleteSite(ds, withIssued, f.admin)).rejects.toThrow(/issued documents/);
    expect(await deleted('sites', withIssued)).toBe(false);
  });
});
