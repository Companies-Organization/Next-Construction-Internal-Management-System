# Release queue

Finished work waiting for the owner to commit and deploy. Claude adds an entry at stage 7 of
the `work` skill. The owner removes it (or marks it shipped) after deploying.

Entry format:

```
## <yyyy-mm-dd> <title>   (size S/M/L)
- Work folder: .claude/work/<yyyy-mm-dd-slug>/
- Files: <main files changed>
- Migration: none | <ClassName> (run `npm run db:migrate` after deploy)
- Env changes: none | <VAR> (add to the server's .env before deploy)
- Review: GO (<date>) | not needed (S)
- Suggested commit message: <one line>
- Status: waiting for commit
```

---

<!-- Entries go below, newest first. -->

## 2026-12-31 Phone bottom bar and compact lists (size M)

- Work folder: .claude/work/2026-12-31-mobile-ui/
- Files: components/layout (BottomNav, AppShell), components/data-table (MobileList, DataTable, FilterPanel), every list page
- Migration: none
- Env changes: none
- Review: GO (2026-12-31), self-review only, no separate reviewer; client portal, supervisor sign-in, dark mode and a real phone not tested
- Suggested commit message: Add phone bottom bar and compact list rows
- Status: waiting for commit

## 2026-12-31 Vercel project settings (size M)

- Work folder: .claude/work/2026-12-31-vercel-deploy/ (deploy.sh, run by the owner)
- Files: vercel.json (nextjs, region sin1), .vercelignore, .gitignore (.vercel)
- Migration: none
- Env changes: all production variables set in Vercel
- Review: deployed 2026-12-31; health and sign-in pages PASS; signed-in use and uploads not tested
- Suggested commit message: Add Vercel settings
- Status: live; waiting for commit

## 2026-12-31 Encrypted backup to Google Drive (size L)

- Work folder: none
- Files: scripts/backup*.ts, scripts/_backup.ts, src/server/backup/*, package.json, README
- Migration: none
- Env changes: none (BACKUP_DIR only if Google Drive is not found); password in the macOS Keychain
- Review: gates PASS; no separate review; database backup and restore PASS on the test database.
  Not tested: Neon, Cloudinary file download, Google Drive, the daily schedule
- Suggested commit message: Add encrypted database and file backup to Google Drive
- Status: waiting for live test and commit

## 2026-12-31 Large photos are shrunk before upload (size M)

- Work folder: none
- Files: src/lib/image-shrink.ts (+ test), FileUploadField.tsx, MultiPhotoField.tsx
- Migration: none
- Env changes: none
- Review: gates PASS; no separate review; live test PASS (7 MB PNG stored as 1.5 MB JPEG, 5 s).
  Not tested: a real phone photo (rotation), a real NIC or bill (readability)
- Suggested commit message: Shrink large photos in the browser before upload
- Status: waiting for commit

## 2026-12-31 Cloudinary as a file storage option (size L)

- Work folder: .claude/work/2026-12-31-cloudinary-storage/
- Files: src/server/storage/storage.ts, src/server/config/env.ts, their tests, README, security skill
- Migration: none
- Env changes: only if used: STORAGE_DRIVER=cloudinary, CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET
- Review: self-review; gates PASS; live upload and download against Cloudinary PASS (31/12/2026,
  small PNG and PDF, seen in Cloudinary); 7 MB photo PASS but over 30 s; delete not tested live
- Suggested commit message: Add Cloudinary as a private file storage option
- Status: waiting for commit

## 2026-12-01 Site expenses and the site audit report (PDF) (size L)

- Work folder: .claude/work/2026-11-30-site-expenses-audit/
- Files: site-expenses (lib, validation, service, Expenses tab), expense types (Master data), site-audit
  (lib, service, SiteAuditPdf, /api/sites/[id]/audit-pdf, period dialog), site-money.sql.ts, pdf-kit.tsx
  (shared with DocumentPdf), site-costs, site-report, PdfViewer, en.ts, nav, lists.service; tests
- Migration: AddSiteExpenses1796091878705 (run `npm run db:migrate` after deploy; backup first).
  Adds expense types (7 starting rows) and the EXPENSE_BILL file purpose.
- Env changes: none
- Review: GO (2026-12-01, after fixes); live test 14 PASS / 0 FAIL (phone width not checked; bill
  photo tested by API); live-test findings fixed and the audit PDF re-checked
- Suggested commit message: Site expenses with types, and a site audit report PDF
- Status: waiting for commit

## 2026-11-30 Machine hire (day sheet, Rented tab) and machine purchase in site costs (size L)

- Work folder: .claude/work/2026-11-30-machine-hire-purchase/
- Files: machine-hire.ts/.service.ts/.sql.ts, entities machine-hire(+day), validation, machine-hires
  pages, MachinesHome (Our machines / Rented), SiteMachineHires, components/machines/*, supplier,
  machine, site-costs, dashboard and site services, SupplierPaymentDialog, MachineForm, SiteForm,
  MySiteView, site-report, nav, en.ts, seed-demo; tests machine-hire(.int), machine-purchase.int
- Migration: AddMachineHire1796031629558 (run `npm run db:migrate` after deploy; take a backup first —
  `down()` drops hire payment allocations). Adds supplier type "Machine hire".
- Env changes: none
- Review: GO (2026-11-30, after fixes); live test 12 PASS / 0 FAIL (phone width and site-report
  download not checked)
- Suggested commit message: Machine hire with day sheet and Rented tab; machine hire and purchase in site costs
- Status: committed by the owner (e703719 "4"); waiting for deploy

## 2026-11-28/29 Documents, PDF viewer, S3 storage, client sign-in, Master data, demo data (size L)

- Work folders: .claude/work/2026-11-28-documents/, 2026-11-29-document-pdf-view/,
  2026-11-29-r2-storage/ (S3), 2026-11-29-client-login/; Master data and demo data (no folder)
- Migration: AddDocuments1795885748048 (run `npm run db:migrate` after deploy)
- Env changes: STORAGE_DRIVER, S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY (see
  .env.production.example; use a separate production bucket and IAM user)
- New files to keep: public/fonts/archivo/ (PDF font, OFL), scripts/demo-photos/ (Pexels, CREDITS.md)
- Review: GO for each (documents, PDF view, storage, client sign-in)
- Status: committed by the owner (387faa8 "3"); waiting for deploy

## 2026-11-28 Machine location list; sites can finish with machines waiting to return (size M)

- Work folder: .claude/work/2026-11-28-machine-location/
- Files: src/lib/machines.ts (+ test), src/components/machines/LocationField.tsx, machines/MachineForm.tsx,
  machines/[id]/MachineDialogs.tsx, MachinesTable.tsx, MachineDetailView.tsx, sites/[id]/SiteMachines.tsx,
  sites/SiteForm.tsx, sites/[id]/edit/page.tsx, machine.service.ts, site.service.ts, dashboard.service.ts,
  DashboardView.tsx, en.ts, machine-finished-site.int.test.ts, machinery + clients-sites skills, QA guides (SITE-05, MCH-02)
- Migration: none
- Env changes: none
- Review: light review; live test 12/13 PASS, the one FAIL (Move offered "Main store" for a machine already
  there) fixed and covered by a unit test; "Found at" dialog not checked live
- Suggested commit message: Machines: one Location list; sites can finish with machines waiting to return
- Status: waiting for commit

## 2026-11-28 Dark mode for the whole app (size M)

- Work folder: .claude/work/2026-11-28-dark-mode/
- Files: src/theme/theme.ts (createAppTheme light/dark, tokens tableHead, brandInk) + theme.test.ts,
  src/lib/ui-prefs.ts (THEME_COOKIE nc_theme, parseThemeMode, THEME_COLOR) + test,
  src/components/ThemeModeProvider.tsx, src/app/layout.tsx, AppShell.tsx (header switch), en.ts,
  table heads #EDF3F7 → tableHead (10 places), BrandMark.tsx, MultiPhotoField.tsx
- Migration: none
- Env changes: none
- Review: light review, live test 6/7 PASS (375 px header not run)
- Suggested commit message: Add dark mode with a header switch, kept per browser
- Status: waiting for commit

## 2026-11-28 Client portal phase 2: work plan, daily progress, supervisor My sites (size L)

- Work folder: .claude/work/2026-11-28-client-portal/
- Files: src/lib/site-plan.ts, src/lib/validation/{site-plan,site-progress}.ts,
  src/server/entities/{site-plan-task,site-daily-progress}.entity.ts, user.entity.ts (employeeId),
  src/server/services/{site-plan,site-progress,site-work}.service.ts, user/employee/site/portal services,
  src/app/api/files/_, src/app/(app)/site-work/actions.ts, sites/actions.ts, src/app/(app)/my-sites/_,
  src/components/site-work/*, admin users form, dashboard redirect, nav, portal site page, en.ts, skills
- Migration: AddSitePlanAndProgress1795863300387 (run `npm run db:migrate` after deploy; after the two phase 1
  migrations; already applied to dev on 2026-11-28, backup backups/dev-20261128-164355-live.dump)
- Env changes: none
- Review: GO (2026-11-28); 4 MINOR + live-test D5 fixed after review; live test 6/6 PASS
- Also (28/11): portal uses the staff layout (AppShell with portal menu, breadcrumbs, account links;
  PortalShell.tsx, portal layout.tsx, nav.ts `exact`, portal-shell.test.ts)
- Also (28/11): portal home is a dashboard like the staff one (src/lib/portal-dashboard.ts + test,
  getPortalDashboard, PortalDashboardView.tsx; shared tile src/components/dashboard/Kpi.tsx; PortalSites.tsx removed)
- Suggested commit message: Add client portal phase 2: site work plan, daily progress and supervisor My sites
- Status: waiting for commit (commit together with or after phase 1)

## 2026-11-28 Client portal phase 1: client sign-ins, /portal, payment requests (size L)

- Work folder: .claude/work/2026-11-28-client-portal/
- Files: src/lib/auth/roles.ts, src/server/auth/{policy,require-role,redirect,session}.ts, src/proxy.ts,
  src/server/services/{portal-user,portal,payment-request}.service.ts, site.service.ts (recordPaymentTx),
  src/server/entities/{user,client-payment-request}.entity.ts, src/app/api/files/_,
  src/app/(portal)/portal/_, src/app/(app)/payment-requests/*, clients/[id] PortalAccessCard, en.ts,
  .claude/skills/client-portal/, CLAUDE.md
- Migration: AddClientRole1795846150675, AddClientPortal1795846150676 (run `npm run db:migrate` after deploy;
  already applied to dev on 2026-11-28, backup backups/dev-20261128-153132-live.dump)
- Env changes: none
- Review: GO (2026-11-28); 5 MINOR fixed after review; live test PASS after fixing D1–D3 (portal home crash,
  approve dialog reason, cheque details)
- Suggested commit message: Add client portal phase 1: client sign-ins, /portal and payment requests with admin approval
- Status: waiting for commit

## 2026-11-27 Site report wording, number format and file date, N14 and N15 (size L)

- Work folder: .claude/work/2026-11-27-site-report-text/
- Files: `src/components/sites/site-report.ts`, `src/components/sites/site-report.test.ts`, `src/lib/strings/en.ts`
- Migration: none
- Env changes: none
- Review: GO (2026-11-27, reviewer agent; its finding closed); all gates PASS; checked with one download
- Suggested commit message: Fix site report wording, number format and file date
- Status: waiting for commit

## 2026-11-27 Dates as DD/MM/YYYY and correct wording, GEN-02 and GEN-18 (size L)

- Work folder: .claude/work/2026-11-27-date-and-count-messages/
- Files: `src/lib/format.ts`, `src/components/HistoryTimeline.tsx`, `src/lib/strings/en.ts`, the audit-log, employee, machine and site services, 4 new test files
- Migration: none
- Env changes: none
- Review: GO (2026-11-27, reviewer agent); all gates PASS; checked in the running app
- Suggested commit message: Show dates as DD/MM/YYYY in messages and history
- Status: waiting for commit

## 2026-11-27 A refused sign-in is not recorded as a sign-in (size L)

- Work folder: .claude/work/2026-11-27-refused-sign-in-record/
- Files: `src/server/services/auth.service.ts`, `src/server/services/token.service.ts`, `src/server/services/token.int.test.ts`, security skill
- Migration: none
- Env changes: none
- Review: GO (2026-11-27, reviewer agent; its findings closed); all gates PASS; checked in the running app
- Suggested commit message: Record a sign-in only when its session is saved
- Status: waiting for commit (commit together with the sign-in lock entry below: same files)

## 2026-11-27 Sign-ins stay correct when two things happen at once (size L)

- Work folder: .claude/work/2026-11-27-token-lock-order/
- Files: `src/server/services/token.service.ts`, `src/server/services/auth.service.ts`, `src/server/services/token.int.test.ts`, security skill
- Migration: none
- Env changes: none
- Review: GO (2026-11-27, reviewer agent; 1 minor in the backlog); all gates PASS; checked in the running app
- Suggested commit message: Lock the user before touching their sign-ins
- Status: waiting for commit

## 2026-11-27 There is always one active Admin, also when two act at once, N13 (size L)

- Work folder: .claude/work/2026-11-27-last-admin-race/
- Files: `src/server/services/user.service.ts`, `src/server/services/user.int.test.ts`
- Migration: none
- Env changes: none
- Review: GO (2026-11-27, reviewer agent); all gates PASS; user screens checked in the running app; the at-once case checked on the test database
- Suggested commit message: Keep at least one active Admin when two act at the same moment
- Status: waiting for commit

## 2026-11-27 The meter message shows when "No meter" still has a reading, N11 (size S)

- Work folder: none (size S)
- Files: `src/app/(app)/machines/MachineForm.tsx`, `src/app/(app)/machines/machine-form-meter.test.ts`
- Migration: none
- Env changes: none
- Review: not needed (S); gates PASS (integration tests skipped, test database off); checked in the running app
- Suggested commit message: Show the meter message when No meter still has a reading
- Status: waiting for commit

## 2026-11-27 Supplier payment errors show under the right bill, N4 (size L)

- Work folder: .claude/work/2026-11-27-supplier-payment-error-row/
- Files: `src/lib/validation/supplier.ts`, `src/server/services/supplier.service.ts`, `src/lib/validation/supplier.test.ts`, `src/server/services/supplier-payment.int.test.ts`
- Migration: none
- Env changes: none
- Review: GO (2026-11-27, reviewer agent); all gates PASS; checked in the running app
- Suggested commit message: Show supplier payment errors under the bill they belong to
- Status: waiting for commit

## 2026-11-27 Save stays usable after a change made while a page loads (size L)

- Work folder: .claude/work/2026-11-27-save-button-n6/
- Files: `src/components/form/use-hydrated.ts`, the employee, client, site, machine and supplier forms, `src/app/forms-before-ready.test.ts`, security skill
- Migration: none
- Env changes: none
- Review: GO (2026-11-27, self-review); all gates PASS; checked in the running app
- Suggested commit message: Keep Save usable after an early change on edit forms
- Status: waiting for commit (commit together with the entry below: same files)

## 2026-11-27 Form fields never go into the web address (size L)

- Work folder: .claude/work/2026-11-27-signin-password-url/
- Files: `LoginForm.tsx`, `ChangePasswordForm.tsx`, the employee, client, site, machine and supplier forms, `src/components/form/use-hydrated.ts`, `src/app/forms-before-ready.test.ts`, security skill
- Migration: none
- Env changes: none
- Review: GO (2026-11-27, self-review); all gates PASS; checked in the running app
- Suggested commit message: Stop forms submitting before the page loads
- Status: waiting for commit

## 2026-11-27 QA report fixes: expired-session saves, repair cost site, sign-in text (size L)

- Work folder: .claude/work/2026-11-26-qa-report-fixes/
- Files: `src/proxy.ts`, `src/app/api/auth/session-refresh/route.ts`, `src/server/http/session-gate.ts`, `src/components/auth/SessionKeeper.tsx`, machine entity/service/schema/screens, `site-costs.service.ts`, `src/lib/machines.ts`, `en.ts`, `scripts/seed-demo.ts`, tests, QA guide, skills
- Migration: AddRepairSite1795746426861 (run the migrate step before the new app; applied to the dev DB on 2026-11-27)
- Env changes: none
- Review: GO (2026-11-27, self-review); all gates PASS; expired-session check passed on the running app
- Suggested commit message: Fix saving after session expiry and charge repairs to a chosen site
- Status: waiting for commit

## 2026-11-26 Three environments: development, test, production (size L)

- Files: `scripts/_env.ts`, `scripts/_db.ts`, `.env.test`, `.env.production.example`, `.env.example`, `docker-compose.test.yml`, `docker-compose.prod.yml`, `vitest.integration.mts`, `vitest.config.mts`, `src/test/*`, `src/server/auth/db-rate-limit.int.test.ts`, `package.json` (test:int, test:db:\*), `.gitignore`, `README.md`, `CLAUDE.md`, `.claude/*`
- Migration: none
- Env changes: none for development. Production: create `.env.production` on the server from the example.
- Review: gates PASS (int included); no separate review
- Suggested commit message: Add test and production environments with integration tests
- Status: waiting for commit
