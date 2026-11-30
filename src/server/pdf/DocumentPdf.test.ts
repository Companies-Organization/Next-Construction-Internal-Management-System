import { renderToBuffer } from '@react-pdf/renderer';
import { describe, expect, it } from 'vitest';
import { documentView } from '@/lib/documents';
import { DocumentPdf } from './DocumentPdf';

const view = documentView({
  type: 'QUOTATION',
  status: 'ISSUED',
  number: 'QUO-0001',
  revision: 1,
  title: 'Boundary wall',
  issueDate: '2026-11-20',
  validUntil: null,
  dueDate: null,
  toBlock: 'Mr. K. Weerasinghe\nKurunegala',
  scope: null,
  notes: null,
  terms: null,
  lines: [{ description: 'Wall', quantity: '120', unit: 'ft', rate: '6500', amount: '780000.00' }],
  subtotal: '780000.00',
  discount: '0.00',
  vatPercent: null,
  vatAmount: '0.00',
  total: '780000.00',
  site: null,
  asAt: '2026-11-29',
});
const letterhead = {
  name: 'Next Construction (Pvt) Ltd',
  addressLine: null,
  phones: [],
  email: null,
  website: null,
  vatNo: null,
  bankDetails: null,
  footer: null,
};

describe('DocumentPdf', () => {
  it('embeds the brand font Archivo, regular and bold, so every viewer shows the same text', async () => {
    const pdf = (await renderToBuffer(DocumentPdf({ view, letterhead, logo: null }))).toString(
      'latin1',
    );
    expect(pdf).toMatch(/\/BaseFont \/[A-Z]{6}\+Archivo-Regular/);
    expect(pdf).toMatch(/\/BaseFont \/[A-Z]{6}\+Archivo-Bold/);
    expect(pdf).toContain('/FontFile2');
    // react-pdf still names its default Helvetica for empty text runs, but draws no glyphs with it.
  }, 30_000);
});
