/**
 * The PDF download route with real sessions: admin only, 404 for anything that is not a live
 * document, and a real PDF (with the logo) for the admin (test database only).
 */
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { companyProfileSchema, documentSchema } from '@/lib/validation/document';
import type { SessionUser } from '@/server/auth/session';
import { saveCompanyProfile } from '@/server/services/company-profile.service';
import {
  createDraft,
  deleteDraft,
  getDocument,
  issueDocument,
  reviseDocument,
} from '@/server/services/document.service';
import { openTestDb } from '@/test/db';
import { addFile, dropFixture, makeFixture, type PortalFixture } from '@/test/portal-fixture';

const PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082',
  'hex',
);
const session = vi.hoisted(() => ({ current: null as SessionUser | null }));
vi.mock('@/server/auth/session', () => ({
  getSession: async () => session.current,
  getClientIp: async () => '127.0.0.1',
}));
vi.mock('@/server/db/data-source', () => ({ getDataSource: async () => ds }));
vi.mock('@/server/storage/storage', () => ({
  storage: () => ({
    get: async () => PNG,
    put: async () => undefined,
    remove: async () => undefined,
  }),
}));

let ds: DataSource;
let f: PortalFixture;
const docIds: string[] = [];
const { GET } = await import('./route');

const user = (role: SessionUser['role']): SessionUser => ({
  id: f.admin.id,
  username: 'u',
  fullName: 'U',
  email: null,
  role,
  mustChangePassword: false,
  sessionId: randomUUID(),
  clientId: role === 'CLIENT' ? f.clientA : null,
});

const get = (id: string) =>
  GET(new NextRequest(`http://localhost:3000/api/documents/${id}/pdf`), {
    params: Promise.resolve({ id }),
  });

const draft = async () => {
  const { id } = await createDraft(
    ds,
    documentSchema.parse({
      type: 'QUOTATION',
      title: 'Route test',
      clientId: f.clientA,
      lines: [{ description: 'Work', quantity: '2', unit: 'LS', rate: '1500' }],
    }),
    f.admin,
  );
  docIds.push(id);
  return id;
};

beforeAll(async () => {
  ds = await openTestDb();
  f = await makeFixture(ds);
  await ds.query(`DELETE FROM company_profile`);
  const logo = await addFile(ds, f.admin.id, 'LETTERHEAD_LOGO');
  f.fileIds.push(logo);
  await saveCompanyProfile(
    ds,
    companyProfileSchema.parse({
      name: 'Route Test Co',
      addressLine: '1 Main Street',
      phones: [{ number: '077 123 4567', label: 'OFFICE', isPrimary: true }],
      email: 'info@example.lk',
      bankDetails: 'Bank X 123',
      logoFileId: logo,
    }),
    f.admin,
  );
});
afterAll(async () => {
  await ds.query(`UPDATE documents SET "previousRevisionId" = NULL WHERE id = ANY($1)`, [docIds]);
  await ds.query(`DELETE FROM document_lines WHERE "documentId" = ANY($1)`, [docIds]);
  await ds.query(`DELETE FROM documents WHERE id = ANY($1)`, [docIds]);
  await ds.query(`DELETE FROM audit_logs WHERE "entityId" = ANY($1)`, [docIds]);
  await ds.query(`DELETE FROM company_profile`);
  await ds.query(`DELETE FROM audit_logs WHERE "entityType" = 'CompanyProfile' AND "userId" = $1`, [
    f.admin.id,
  ]);
  await dropFixture(ds, f);
  await ds.destroy();
});
beforeEach(() => {
  session.current = null;
});

describe('GET /api/documents/[id]/pdf', () => {
  it('is 401 without a session and 403 for every role but ADMIN', async () => {
    const id = await draft();
    expect((await get(id)).status).toBe(401);
    for (const role of ['MANAGER', 'ACCOUNTANT', 'SITE_SUPERVISOR', 'CLIENT'] as const) {
      session.current = user(role);
      expect((await get(id)).status, role).toBe(403);
    }
  });

  it('is 404 for a bad id, an unknown id and a deleted draft', async () => {
    session.current = user('ADMIN');
    expect((await get('not-a-uuid')).status).toBe(404);
    expect((await get(randomUUID())).status).toBe(404);
    const id = await draft();
    await deleteDraft(ds, id, f.admin);
    expect((await get(id)).status).toBe(404);
  });

  it("prints the app's own logo mark when no logo is uploaded (owner, 2026-11-29)", async () => {
    session.current = user('ADMIN');
    const [{ logoFileId }] = (await ds.query(`SELECT "logoFileId" FROM company_profile`)) as [
      { logoFileId: string },
    ];
    await ds.query(`UPDATE company_profile SET "logoFileId" = NULL`);
    try {
      const pdf = Buffer.from(await (await get(await draft())).arrayBuffer()).toString('latin1');
      expect(pdf).toMatch(/\/Subtype\s*\/Image/);
    } finally {
      await ds.query(`UPDATE company_profile SET "logoFileId" = $1`, [logoFileId]);
    }
  });

  it('gives the admin a PDF named after the number and revision, never cached', async () => {
    session.current = user('ADMIN');
    const id = await draft();
    const asDraft = await get(id);
    expect(asDraft.status).toBe(200);
    expect(asDraft.headers.get('content-type')).toBe('application/pdf');
    expect(asDraft.headers.get('content-disposition')).toMatch(
      /^attachment; filename="DRAFT-[0-9a-f]{8}\.pdf"$/,
    );
    expect(asDraft.headers.get('cache-control')).toBe('no-store');
    expect(asDraft.headers.get('x-content-type-options')).toBe('nosniff');
    const bytes = Buffer.from(await asDraft.arrayBuffer());
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    expect(bytes.length).toBeGreaterThan(1000);

    await issueDocument(ds, id, f.admin);
    const { id: rev2 } = await reviseDocument(ds, id, f.admin);
    docIds.push(rev2);
    await issueDocument(ds, rev2, f.admin);
    const number = (await getDocument(ds, rev2))!.number!;
    const res = await get(rev2);
    expect(res.headers.get('content-disposition')).toBe(
      `attachment; filename="${number}-Rev-2.pdf"`,
    );
    expect(
      Buffer.from(await res.arrayBuffer())
        .subarray(0, 5)
        .toString(),
    ).toBe('%PDF-');
    const first = await get(id);
    expect(first.headers.get('content-disposition')).toBe(`attachment; filename="${number}.pdf"`);
  });
});
