import { describe, expect, it } from 'vitest';
import {
  companyProfileSchema,
  documentSchema,
  newDocumentSchema,
  voidDocumentSchema,
} from './document';

const line = (over: Record<string, unknown> = {}) => ({
  description: 'Foundation work',
  quantity: '2.5',
  unit: 'sq ft',
  rate: '2500.50',
  ...over,
});

const doc = (over: Record<string, unknown> = {}) => ({
  type: 'QUOTATION',
  title: 'House at Kandy',
  clientId: '',
  siteId: '',
  toBlock: 'Mr A\nKandy',
  issueDate: '',
  validUntil: '',
  dueDate: '',
  scope: '',
  lines: [line()],
  discount: '',
  vatPercent: '',
  notes: '',
  terms: '',
  ...over,
});

const issues = (input: unknown) => {
  const r = documentSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => i.path.join('.'));
};

describe('documentSchema header', () => {
  it('accepts a valid quotation and fills the defaults', () => {
    const out = documentSchema.parse(doc());
    expect(out.discount).toBe('0.00');
    expect(out.vatPercent).toBeNull();
    expect(out.clientId).toBeNull();
    expect(out.lines[0]).toMatchObject({ quantity: '2.5', rate: '2500.50', unit: 'sq ft' });
  });

  it('requires a type and a title of at most 150 characters', () => {
    expect(issues(doc({ type: 'LETTER' }))).toContain('type');
    expect(issues(doc({ title: '  ' }))).toContain('title');
    expect(issues(doc({ title: 'x'.repeat(151) }))).toContain('title');
    expect(issues(doc({ title: 'x'.repeat(150) }))).toEqual([]);
  });

  it('requires the To block when no client is chosen', () => {
    expect(issues(doc({ toBlock: '' }))).toContain('toBlock');
    expect(issues(doc({ toBlock: '', clientId: '11111111-1111-4111-8111-111111111111' }))).toEqual(
      [],
    );
  });
});

describe('documentSchema lines', () => {
  it('checks each line field', () => {
    expect(issues(doc({ lines: [line({ description: '' })] }))).toContain('lines.0.description');
    expect(issues(doc({ lines: [line({ quantity: '0' })] }))).toContain('lines.0.quantity');
    expect(issues(doc({ lines: [line({ quantity: '1.2345' })] }))).toContain('lines.0.quantity');
    expect(issues(doc({ lines: [line({ rate: '25.555' })] }))).toContain('lines.0.rate');
    expect(issues(doc({ lines: [line({ rate: '0' })] }))).toEqual([]);
    expect(issues(doc({ lines: [line({ unit: 'x'.repeat(21) })] }))).toContain('lines.0.unit');
  });

  it('needs one line for a quotation and an invoice, none for a proposal, at most 100', () => {
    expect(issues(doc({ lines: [] }))).toContain('lines');
    expect(issues(doc({ type: 'INVOICE', lines: [] }))).toContain('lines');
    expect(issues(doc({ type: 'PROPOSAL', lines: [] }))).toEqual([]);
    expect(issues(doc({ lines: Array.from({ length: 100 }, () => line()) }))).toEqual([]);
    expect(issues(doc({ lines: Array.from({ length: 101 }, () => line()) }))).toContain('lines');
  });
});

describe('newDocumentSchema', () => {
  it('makes quotations and invoices only; proposals are paused (owner, 2026-11-29)', () => {
    expect(newDocumentSchema.safeParse(doc({})).success).toBe(true);
    expect(newDocumentSchema.safeParse(doc({ type: 'INVOICE' })).success).toBe(true);
    const r = newDocumentSchema.safeParse(doc({ type: 'PROPOSAL', lines: [] }));
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path.join('.'))).toEqual(['type']);
  });
});

describe('documentSchema discount, VAT and dates', () => {
  it('turns an empty discount into 0.00 and an empty VAT into null', () => {
    const out = documentSchema.parse(doc({ discount: '', vatPercent: '' }));
    expect([out.discount, out.vatPercent]).toEqual(['0.00', null]);
    expect(documentSchema.parse(doc({ discount: '500' })).discount).toBe('500.00');
  });

  it('accepts VAT 15.5 and refuses 100.01 and -1', () => {
    expect(documentSchema.parse(doc({ vatPercent: '15.5' })).vatPercent).toBe('15.50');
    expect(documentSchema.parse(doc({ vatPercent: '100' })).vatPercent).toBe('100.00');
    expect(issues(doc({ vatPercent: '100.01' }))).toContain('vatPercent');
    expect(issues(doc({ vatPercent: '-1' }))).toContain('vatPercent');
  });

  it('refuses a valid-until or due date before the issue date, on that field', () => {
    expect(issues(doc({ issueDate: '2026-11-10', validUntil: '2026-11-09' }))).toEqual([
      'validUntil',
    ]);
    expect(
      issues(doc({ type: 'INVOICE', issueDate: '2026-11-10', dueDate: '2026-11-09' })),
    ).toEqual(['dueDate']);
    expect(issues(doc({ issueDate: '2026-11-10', validUntil: '2026-11-10' }))).toEqual([]);
  });

  it('keeps valid-until only for proposals and quotations, due date only for invoices', () => {
    const q = documentSchema.parse(doc({ validUntil: '2026-12-01', dueDate: '2026-12-02' }));
    expect([q.validUntil, q.dueDate]).toEqual(['2026-12-01', null]);
    const i = documentSchema.parse(
      doc({ type: 'INVOICE', validUntil: '2026-12-01', dueDate: '2026-12-02' }),
    );
    expect([i.validUntil, i.dueDate]).toEqual([null, '2026-12-02']);
  });
});

describe('voidDocumentSchema', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  it('needs a reason of 3 to 300 characters', () => {
    expect(voidDocumentSchema.safeParse({ id, reason: 'ab' }).success).toBe(false);
    expect(voidDocumentSchema.safeParse({ id, reason: '' }).success).toBe(false);
    expect(voidDocumentSchema.safeParse({ id, reason: 'Wrong client' }).success).toBe(true);
    expect(voidDocumentSchema.safeParse({ id, reason: 'x'.repeat(301) }).success).toBe(false);
  });
});

describe('companyProfileSchema', () => {
  const profile = (over: Record<string, unknown> = {}) => ({
    name: 'Next Construction',
    addressLine: '',
    phones: [],
    email: '',
    website: '',
    vatNo: '',
    bankDetails: '',
    defaultTerms: '',
    footer: '',
    logoFileId: '',
    ...over,
  });
  const bad = (input: unknown) => {
    const r = companyProfileSchema.safeParse(input);
    return r.success ? [] : r.error.issues.map((i) => i.path.join('.'));
  };

  it('requires a name', () => {
    expect(bad(profile({ name: '' }))).toContain('name');
    expect(bad(profile())).toEqual([]);
  });

  it('accepts a valid or empty email only', () => {
    expect(bad(profile({ email: 'a@b.lk' }))).toEqual([]);
    expect(bad(profile({ email: 'nope' }))).toContain('email');
    expect(companyProfileSchema.parse(profile()).email).toBeNull();
  });

  it('normalises phones and takes a uuid or null for the logo', () => {
    const out = companyProfileSchema.parse(
      profile({
        phones: [{ number: '077 123 4567', label: 'MOBILE', isPrimary: true }],
        logoFileId: '11111111-1111-4111-8111-111111111111',
      }),
    );
    expect(out.phones[0]?.number).toBe('+94771234567');
    expect(out.logoFileId).toBe('11111111-1111-4111-8111-111111111111');
    expect(companyProfileSchema.parse(profile()).logoFileId).toBeNull();
    expect(bad(profile({ logoFileId: 'abc' }))).toContain('logoFileId');
  });
});
