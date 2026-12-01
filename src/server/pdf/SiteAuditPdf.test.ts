import { renderToBuffer } from '@react-pdf/renderer';
import { describe, expect, it } from 'vitest';
import { SiteAuditPdf } from './SiteAuditPdf';
import { sampleAudit } from './site-audit-sample';

const letterhead = {
  name: 'Next Construction (Pvt) Ltd',
  addressLine: 'No. 12, Galle Road, Mirissa',
  phones: [],
  email: null,
  website: null,
  vatNo: null,
  bankDetails: null,
  footer: null,
};
const render = async (opts: Parameters<typeof sampleAudit>[0] = {}) =>
  (
    await renderToBuffer(SiteAuditPdf({ audit: sampleAudit(opts), letterhead, logo: null }))
  ).toString('latin1');
const pages = (pdf: string) => (pdf.match(/\/Type \/Page\b/g) ?? []).length;

describe('SiteAuditPdf', () => {
  it('embeds the brand font Archivo, regular and bold', async () => {
    const pdf = await render();
    expect(pdf).toMatch(/\/BaseFont \/[A-Z]{6}\+Archivo-Regular/);
    expect(pdf).toMatch(/\/BaseFont \/[A-Z]{6}\+Archivo-Bold/);
    expect(pdf).toContain('/FontFile2');
  }, 30_000);

  it('a site with 400 money-out lines takes more than one page', async () => {
    expect(pages(await render({ wageLines: 12 }))).toBeGreaterThanOrEqual(1);
    expect(pages(await render({ wageLines: 400 }))).toBeGreaterThan(pages(await render()));
  }, 60_000);

  it('an empty site still renders', async () => {
    const pdf = await render({ empty: true });
    expect(pdf.startsWith('%PDF-')).toBe(true);
    expect(pages(pdf)).toBeGreaterThanOrEqual(1);
  }, 30_000);
});
