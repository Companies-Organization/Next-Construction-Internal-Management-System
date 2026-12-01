---
name: clients-sites
description: Clients, construction sites, payment plans (stages), extra work (variations), client payments and receipts, site costs, budget alerts, the site report and the dashboard in the Next Construction app. Client payments and costs are money, so changes are size L. Use for anything under /clients, /sites or /dashboard.
---

# Clients, sites, costs and dashboard

Rules verified in code on 2026-11-26. Product decisions from 2026-11-25.

## Where

| What        | Where                                                                                         |
| ----------- | --------------------------------------------------------------------------------------------- |
| Constants   | `src/lib/clients.ts`, `src/lib/sites.ts`, `src/lib/site-ui.ts`                                |
| Money maths | `src/lib/site-money.ts` (`resolvePlan`, `stageStatus`, `siteTotals`), `src/lib/site-costs.ts` |
| Schemas     | `src/lib/validation/client.ts`, `site.ts` (+ tests)                                           |
| Services    | `client.service.ts`, `site.service.ts`, `site-costs.service.ts`, `dashboard.service.ts`       |
| Screens     | `src/app/(app)/clients/`, `src/app/(app)/sites/`, `src/app/(app)/dashboard/`                  |
| UI          | `src/components/sites/SiteCostsCard.tsx`, `site-report.ts` (Excel)                            |
| Lookups     | `/admin/site-work-types`, `/admin/contract-types`                                             |

## Clients

- Number `CLI-...`. Type `INDIVIDUAL` or `COMPANY`, origin `LOCAL` or `FOREIGN`, status
  `ACTIVE`/`INACTIVE`. Display name: company name, or first + last name (`clientDisplayName`).
- Delete only without history (`clientHasHistory`). Issued, superseded or voided documents count
  as history (2026-11-28, see `documents`); drafts do not.

## Sites

- Number `SITE-...`. Status `NOT_STARTED`, `IN_PROGRESS`, `ON_HOLD`, `COMPLETED`, `CANCELLED`.
- Contract value required (> 0). The contract type says whether we supply materials
  (`includesMaterials`); it can't change to labour-only while deliveries exist.
- **COMPLETED / CANCELLED** is refused while workers are still assigned after the end date.
  Machines may stay on it and show "Waiting to return" (2026-11-28, see `machinery`).
- The client can't change once the site has client payments.
- Delete only with no payments, extra work, machine moves, assignments, deliveries or issued
  documents (2026-11-28, see `documents`);
  otherwise set CANCELLED.

## Payment plan and client payments (money: size L)

- Stages are `PERCENT` or `FIXED`. `resolvePlan`: all-percent plans must total 100 %; the
  amounts must equal the contract value to the cent; rounding (≤ Rs 1) goes to the last
  percent stage.
- A stage with payments can't be removed or reduced below what was paid. A new contract value
  must still fit the plan, each stage's payments, and what has been received.
- Extra work (variations) adds to the total due; it can't be removed once paid against.
- Payment: locks the site (`lockSite`), refuses more than outstanding, more than the stage's or
  variation's balance. Receipt `RCPT-...` from `receipt_no_seq`. Status `RECORDED`/`VOIDED`;
  void instead of delete. Methods `CASH`, `BANK_TRANSFER`, `CHEQUE`.

## Site costs (decided 2026-11-25)

`siteCosts(db, siteIds)` in `site-costs.service.ts`, maths in `summariseCosts`:

- Labour = pay-run lines for the site + **estimated** unpaid attendance (same maths as a pay run,
  current rates).
- Materials = delivery items; transport = delivery transport charges (RECORDED only).
- Repairs = machine maintenance cost whose chosen site is this site
  (`machine_maintenance.siteId`, decided 2026-11-27; see `machinery`). No site chosen = no
  site cost. Records from before then were given the site the old rule counted them for.
- Budget: `NEAR` at ≥ 90 % (`BUDGET_WARN_PERCENT`), `OVER` above 100 %; no budget → no level.
- Profit = total due − total cost. Cash = received − paid out (wages share, supplier
  allocations, repairs counted as paid).

- **Machine hire** (hire charges so far, voided = 0) and **Machine purchase** (charged machine
  prices) are site cost lines since 2026-11-30, in the budget, profit, the site report and cash
  (paid out = hire allocations paid + charged purchase prices). See `machinery`.

## Site expenses and the audit report (2026-12-01)

Work folder `.claude/work/2026-11-30-site-expenses-audit/` (requirement, plan, review GO, live test).

- **Site expenses** (`site_expenses`, `EXP-` numbers; Expenses tab; admin only): date (no future),
  type (Master data "Expense types", `expense_types`), amount, method (cash / bank / cheque),
  optional reference and bill photo (`EXPENSE_BILL`). Editable (audited, history shows from → to)
  until voided; void instead of delete; none on cancelled sites. Each is a site cost ("Expenses", by
  type) and paid out at once (cash).
- **Shared money SQL** `site-money.sql.ts`: the filters used by both `siteCosts` and the audit.
- **Audit report** (`site-audit.service.ts`, maths `src/lib/site-audit.ts`, PDF `SiteAuditPdf.tsx`,
  route `/api/sites/[id]/audit-pdf?from=&to=`, ADMIN only): summary (whole project as at today),
  money in (client payments), money out (wage shares split per payment with a running total so they
  add up to the site share exactly; supplier allocations to deliveries and hires; repairs; machine
  purchase charges; expenses), cash flow by date with running balance and opening balance for a
  range, still owed both ways, voided entries and corrected entries (`correctionFields`: real edits
  only, not day ticks or first charges), who recorded each line.
- **Refuses to print** (400) if money in, money out, closing balance or still owed differ from the
  site's own figures (`auditMismatch`). Recovered advances are dated at the pay run's end; a charged
  machine without a purchase date at the date it was first charged.
- Shared PDF parts (letterhead, Archivo, footer) live in `src/server/pdf/pdf-kit.tsx` (documents too).

## Dashboard

`getDashboard` runs independent queries in parallel: site counts, workers assigned/present
today, client outstanding, overdue stages, owed to suppliers, wages owed (late after 7 days,
`WAGES_LATE_DAYS`), budget near/over, running sites.

## Work plan and daily progress (2026-11-28)

The site page has two more tabs, "Work plan" and "Daily progress" (the old "Payment plan" tab is the
money one). Rules and files are in `client-portal`. A site's start date and expected end date also
bound its plan tasks. A site with plan tasks or daily progress cannot be deleted (same as payments or extra
work): set it to Cancelled.

## Open work

- Fuel logs: not decided whether they are a site cost (backlog).
