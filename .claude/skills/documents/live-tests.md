# Live tests: documents

Against the owner's running app, after `npm run db:migrate`. Backup first
(`.claude/scripts/live/db-backup.sh`): issued documents cannot be deleted. Sign in as `live.admin`,
prefix `ZZTEST`. First make a client and site with contract 1,000,000 and one payment of 300,000
(`clients-sites` live tests 1, 2, 3, 5).

1. Admin → Company letterhead: fill every field, upload a PNG logo → saved; a WEBP logo → refused "JPG or PNG".
2. Documents → New quotation, no client: leave "To" empty → error on "To"; fill it, 2 lines (2.5 × 1,000.00 and 3 × 333.33), discount 500, VAT 18 % → amounts 2,500.00 and 999.99, subtotal 3,499.99, after discount 2,999.99, VAT 540.00 (539.9982 rounded), total 3,539.99, the same before and after save.
3. Discount 3,500.00 → error on discount. VAT 101 → error.
4. Download PDF of the draft → letterhead, logo, "DRAFT" watermark, no number, same figures, DD/MM/YYYY dates.
5. Issue → `QUO-....`, status Issued, form now read-only; Edit and Delete gone. PDF has the number and no watermark.
6. Revise → draft Rev 2 with the same number and lines; Revise again on Rev 1 → refused. Change a rate, Issue → Rev 2 Issued, Rev 1 Superseded (its PDF shows SUPERSEDED). Sequence: a new quotation gets the next number, not one skipped.
7. New quotation for the `ZZTEST` client and site → "To" filled from the client; a site of another client cannot be chosen. Issue; Convert to invoice → draft invoice with the same lines, linked back. Convert again → refused.
8. Issue the invoice → `INV-....`; the page and the PDF show received 300,000.00 and balance 700,000.00 "as at" today. Void the site payment on the site page → invoice shows received 0.00, balance 1,000,000.00. (Re-record it if later steps need it.)
9. Void the proposal or quotation with a reason → Voided, PDF watermark VOID; Revise/Convert gone; void again impossible.
10. New proposal with scope only (no lines) → saves; delete the draft → gone from the list; it never had a number.
11. Documents list: filters by type, status, client and issue date work; totals in LKR.
12. History timeline on a document shows create, issue, revise, void, convert entries.
13. As `live.viewer` (SITE_SUPERVISOR): `/documents`, `/documents/<id>`, `/admin/company-profile` → "No access"; menu has neither entry; `curl` with `token.sh` to `/api/documents/<id>/pdf` → 403. Without a token → 401.
14. Phone width: the document form and line items are usable; dialogs go full screen.
15. Draft: change a rate without saving → Issue is disabled with a tooltip; Save → Issue enabled.
16. Draft quotation with valid-until before the issue date → Issue refused; the message names
    "Valid until" and why.
17. Draft invoice for the `ZZTEST` site → received and balance "as at" today show on screen,
    same as its PDF.
18. Delete the `ZZTEST` client or site while it has only a draft document → allowed (use a second
    test client); with an issued document → refused, "issued documents" named.
19. Clean up: delete drafts; issued documents can't be deleted, so restore the backup with the owner's OK (say so in the report).
