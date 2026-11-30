---
name: documents
description: Proposals, quotations and invoices in the Next Construction app — the company letterhead, drafts with line items, discount and VAT, issue numbers PRO-/QUO-/INV-, revisions, voids, converting a quotation to an invoice, the invoice's received and balance from site client payments, and the PDF made with @react-pdf/renderer. Quotations and invoices are client money, so changes are size L. Use for anything under /documents, /admin/company-profile or /api/documents.
---

# Proposals, quotations and invoices

Built 2026-11-28 (`.claude/work/2026-11-28-documents/`). Owner's decisions from that date.

## Where

| What             | Where                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------ |
| Constants, maths | `src/lib/documents.ts` (`documentTotals`, `previewTotals`, `documentView`, `formatDocumentNo`)         |
| Schemas          | `src/lib/validation/document.ts` (+ tests)                                                             |
| Entities         | `SalesDocument` (`documents`), `DocumentLine` (`document_lines`), `CompanyProfile` (`company_profile`) |
| Migration        | `1795885748048-AddDocuments` (tables + `proposal_no_seq`, `quotation_no_seq`, `invoice_no_seq`)        |
| Services         | `document.service.ts`, `company-profile.service.ts`                                                    |
| PDF              | `src/server/pdf/DocumentPdf.tsx`, route `src/app/api/documents/[id]/pdf/route.ts`                      |
| Screens          | `src/app/(app)/documents/`, `src/app/(app)/admin/company-profile/`, `src/components/documents/`        |
| UI checklist     | `.claude/work/2026-11-28-documents/ui-checklist.md`                                                    |

`SalesDocument`, not `Document`: the name clashes with the DOM type.

## Rules

- **PDF quality** (2026-11-29): the brand font Archivo (regular, bold) is embedded from
  `public/fonts/archivo/` (OFL, `OFL.txt` beside it), so every viewer and printer shows the same text
  (test: `src/server/pdf/DocumentPdf.test.ts`). Words are never hyphenated
  (`Font.registerHyphenationCallback`). The company block wraps beside the type label; footer lines
  are placed from the bottom up and wrap between items. File properties: title "<Type> <number>",
  subject = document title, author/creator = company name.

- **Proposals are paused** (owner, 2026-11-29): `OFFERED_DOCUMENT_TYPES` (quotation, invoice) drives
  the New menu, the type filter, `/documents/new` and `newDocumentSchema` (create refuses a
  proposal); the list action shows only offered types. The enum, sequence, service, tests and old
  records keep PROPOSAL, so adding it back to `OFFERED_DOCUMENT_TYPES` restores it. The demo seed
  makes no proposals.
- **PDF colours and logo** (owner, 2026-11-29): the palette from `src/theme/brand.ts` (slate type and
  table head, blue name/rule/row numbers, orange total). With no uploaded logo (or a missing file)
  the PDF prints the app's own `public/brand/mark.png`.

- **ADMIN only**: pages, actions and the PDF route. Every write is audited in the same
  transaction (`CREATE`, `UPDATE`, `ISSUE`, `SUPERSEDE`, `REVISE`, `VOID`, `CONVERT`, `DELETE`).
- **Letterhead**: one row in Admin → Company letterhead (name, logo, address, phones, email,
  website, VAT no, bank details, default terms, footer). Logo purpose `LETTERHEAD_LOGO`, PNG or
  JPEG only (react-pdf can't draw WEBP), max 2 MB. At issue the letterhead is **copied** into the
  document, so later changes don't alter issued PDFs. Never saved → name `Next Construction` only.
- **To block**: always the stored text; picking a client fills it (editable). Required without a client.
  If client and site are both set, the site must be that client's.
- **Maths** (decimal.js, decimal strings): line = qty × rate, half up to 2 dp; subtotal = sum of
  rounded lines; discount fixed LKR, 0 ≤ discount ≤ subtotal; VAT % optional 0–100 on
  (subtotal − discount), rounded 2 dp; total = subtotal − discount + VAT; max 999,999,999,999.99.
  Totals are recomputed on the server on every save; the browser's figures are ignored.
  Screen and PDF use the same `documentView()`.
- **Lines**: proposal may have none; quotation and invoice need ≥ 1; up to 100. Qty > 0 (3 dp),
  rate ≥ 0, unit free text ≤ 20 chars.
- **Status**: DRAFT → ISSUED → SUPERSEDED (its next revision issued) or VOIDED (with reason).
  Drafts can be deleted (soft); issued, superseded and voided never.
- **Numbers**: taken from the sequence only when rev 1 is issued. Revisions keep the number
  (`QUO-0005 Rev 2`); rev 1 prints no label. One open draft revision per number (unique index).
  Revise and Void only on the latest ISSUED revision; void is refused while a draft revision is open.
- **Convert**: issued QUOTATION → DRAFT INVOICE with title, To, client, site, scope, discount,
  VAT %, terms and lines (not notes or dates), `sourceDocumentId` = the quotation. One live invoice
  per quotation (`UQ_documents_source`); again only after that invoice is voided or its draft deleted.
- **Invoice with a site**: received = the site's RECORDED client payments; balance = site total
  due (contract + extra work) − received. **Live**, printed "as at DD/MM/YYYY". It is a site
  figure; payments are never recorded against an invoice.
- **Watermarks**: DRAFT, VOID, SUPERSEDED; none when issued.
- **Deletion**: clients and sites with issued, superseded or voided documents can't be deleted
  (`clientHasHistory`, `deleteSite`); drafts don't count.
- **View and download** (2026-11-29): clicking a row in Documents, its "View PDF" menu item, or
  "View PDF" on a document opens `PdfViewerDialog` (`src/components/documents/PdfViewer.tsx`).
  It fetches with `apiFetch` (a plain link 401s once the access token expires), shows the blob in
  an iframe with `#toolbar=0&navpanes=0&view=FitH` (owner, 2026-11-29: hide the browser's own
  PDF bar), and the dialog's Print (`contentWindow.print()`) and Download use the same blob. The list dialog also has "Open document". The CSP
  allows `frame-src blob:` for this. `@react-pdf/renderer` is in `serverExternalPackages`.
- **Template** (2026-11-29, from the owner's `NC-QT-2026-1123.pdf`): logo and blue company name,
  the type in spaced capitals, a blue rule, grey info boxes (number, date, valid until or due), a
  navy table (#, Description, Quantity & rate, Amount (LKR)), an orange "TOTAL LKR …" bar,
  notes and terms as bullets, bank details panel, and a centred footer (name • Tel • web • email,
  "<Type> <number> | Page x of y", footer text). "Quantity & rate" is "-" for a lump sum (qty 1,
  unit blank or LS). Numbers stay `QUO-0001` and dates DD/MM/YYYY (owner, 2026-11-29: the
  sample's `NC/QT/2026/1123` and "23 Nov 2026" were not taken). Don't set `lineHeight` on the Page: it stops `render` text (page numbers)
  from printing.
- Formats: LKR, DD/MM/YYYY, Asia/Colombo. The built-in PDF font can't print Sinhala or Tamil.

## Demo data (2026-11-28)

`seedDocuments` in `scripts/seed-demo.ts` runs at the end of the full demo seed. On a database that
already has the demo sites, `npm run db:seed:demo -- --documents` adds only the letterhead (if none is
saved) and the documents, and refuses if any document exists. It makes a voided quotation, an issued
proposal, a quotation revised to Rev 2 (Rev 1 superseded) and converted to a draft invoice, two site
invoices (one with 18 % VAT), a quotation for a non-client, and two drafts. `--reset` clears
`documents` and `document_lines` and the three number sequences, but keeps the letterhead.

## Open work

- Email sending of PDFs (no SMTP in the app); showing documents in `/portal`.
- Sinhala/Tamil font file for PDFs.
- MANAGER/ACCOUNTANT access, if the owner wants it.
- Credit notes, partial or stage invoicing, VAT per line, SSCL.
