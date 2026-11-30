/**
 * The document and letterhead actions refuse everyone but the admin, and work for the admin
 * (test database only).
 */
import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@/server/auth/session';
import { openTestDb } from '@/test/db';
import { dropFixture, makeFixture, type PortalFixture } from '@/test/portal-fixture';

const session = vi.hoisted(() => ({ current: null as SessionUser | null }));
vi.mock('@/server/auth/session', () => ({
  getSession: async () => session.current,
  getClientIp: async () => '127.0.0.1',
}));
vi.mock('@/server/db/data-source', () => ({ getDataSource: async () => ds }));
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }));

let ds: DataSource;
let f: PortalFixture;
const docIds: string[] = [];
const docs = await import('./actions');
const profile = await import('../admin/company-profile/actions');

const user = (role: SessionUser['role']): SessionUser => ({
  id: f.admin.id,
  username: 'u',
  fullName: 'Int Admin',
  email: null,
  role,
  mustChangePassword: false,
  sessionId: randomUUID(),
  clientId: role === 'CLIENT' ? f.clientA : null,
});

const draft = () => ({
  type: 'QUOTATION',
  title: 'Action test',
  clientId: f.clientA,
  lines: [{ description: 'Work', quantity: '1', unit: '', rate: '100' }],
});
const someId = randomUUID();
const calls: [string, () => Promise<{ ok: boolean; error?: string }>][] = [
  ['list', () => docs.listDocumentsAction({})],
  ['create', () => docs.createDocumentAction(draft())],
  ['update', () => docs.updateDocumentAction({ ...draft(), id: someId })],
  ['delete', () => docs.deleteDocumentAction({ id: someId })],
  ['issue', () => docs.issueDocumentAction({ id: someId })],
  ['revise', () => docs.reviseDocumentAction({ id: someId })],
  ['void', () => docs.voidDocumentAction({ id: someId, reason: 'Wrong one' })],
  ['convert', () => docs.convertToInvoiceAction({ id: someId })],
  ['letterhead', () => profile.saveCompanyProfileAction({ name: 'X', phones: [], logoFileId: '' })],
];

beforeAll(async () => {
  ds = await openTestDb();
  f = await makeFixture(ds);
  await ds.query(`DELETE FROM company_profile`);
});
afterAll(async () => {
  const mine = (await ds.query(`SELECT id FROM documents WHERE title = 'Action test'`)) as {
    id: string;
  }[];
  const ids = [...docIds, ...mine.map((m) => m.id)];
  await ds.query(`DELETE FROM document_lines WHERE "documentId" = ANY($1)`, [ids]);
  await ds.query(`DELETE FROM documents WHERE id = ANY($1)`, [ids]);
  await ds.query(`DELETE FROM audit_logs WHERE "entityId" = ANY($1)`, [ids]);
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

describe('document actions', () => {
  it('refuse everyone who is not an admin, and write nothing', async () => {
    const before = (await ds.query(`SELECT count(*)::int AS n FROM documents`)) as { n: number }[];
    for (const role of ['MANAGER', 'ACCOUNTANT', 'SITE_SUPERVISOR', 'CLIENT'] as const) {
      session.current = user(role);
      for (const [name, call] of calls) {
        const res = await call();
        expect(res.ok, `${role} ${name}`).toBe(false);
      }
    }
    const after = (await ds.query(`SELECT count(*)::int AS n FROM documents`)) as { n: number }[];
    expect(after[0]!.n).toBe(before[0]!.n);
    expect(((await ds.query(`SELECT 1 FROM company_profile`)) as unknown[]).length).toBe(0);
  });

  it('refuse a request with no session', async () => {
    for (const [name, call] of calls) expect((await call()).ok, name).toBe(false);
  });

  it('work for the admin: create, issue, revise, void, convert and save the letterhead', async () => {
    session.current = user('ADMIN');
    const created = await docs.createDocumentAction(draft());
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    docIds.push(created.data.id);
    const issued = await docs.issueDocumentAction({ id: created.data.id });
    expect(issued.ok && issued.data.ref).toMatch(/^QUO-/);
    const converted = await docs.convertToInvoiceAction({ id: created.data.id });
    expect(converted.ok).toBe(true);
    if (converted.ok) docIds.push(converted.data.id);
    const revised = await docs.reviseDocumentAction({ id: created.data.id });
    expect(revised.ok).toBe(true);
    if (revised.ok) docIds.push(revised.data.id);
    const voided = await docs.voidDocumentAction({ id: created.data.id, reason: 'Open draft' });
    expect(voided.ok).toBe(false);
    expect((await docs.listDocumentsAction({})).ok).toBe(true);
    expect(
      (await profile.saveCompanyProfileAction({ name: 'X', phones: [], logoFileId: '' })).ok,
    ).toBe(true);
    const bad = await docs.createDocumentAction({ ...draft(), title: '' });
    expect(bad).toMatchObject({ ok: false, fieldErrors: { title: expect.any(Array) } });
  });
});
