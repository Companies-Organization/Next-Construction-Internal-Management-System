---
name: client-portal
description: The client portal in the Next Construction app: portal sign-ins made by the admin, the /portal screens clients see, payment requests (client says "I paid" with a slip, admin approves or rejects), the site work plan and daily progress (admin and site supervisor write, client reads), the supervisor's My sites, and the rules that keep one client away from another's data. Payment requests become client payments, so changes are size L. Use for anything under /portal, /payment-requests, /my-sites, the Work plan and Daily progress tabs of a site, or the "Client portal access" card on a client.
---

# Client portal

Phase 1 built 2026-11-28 (accounts, portal, payment requests). Phase 2 built 2026-11-28 (work plan,
daily progress, supervisor access); both await the live test and the owner's commit.

## Where

| What         | Where                                                                                                                                                                                                                    |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Role, policy | `src/lib/auth/roles.ts` (`STAFF_ROLES`, `ANY_ROLE`), `src/server/auth/policy.ts`, `redirect.ts`                                                                                                                          |
| Guards       | `requireClient` / `requirePageClient` in `src/server/auth/require-role.ts`                                                                                                                                               |
| Rules        | `src/lib/auth/password-gen.ts`, `src/lib/payment-requests.ts`, `src/lib/validation/payment-request.ts`, `portal-user.ts`                                                                                                 |
| Services     | `portal-user.service.ts`, `portal.service.ts`, `payment-request.service.ts`                                                                                                                                              |
| Money        | `recordPaymentTx(em, ...)` in `site.service.ts` (same rules as `recordPayment`)                                                                                                                                          |
| Admin        | `src/app/(app)/clients/[id]/PortalAccessCard.tsx`, `src/app/(app)/payment-requests/`                                                                                                                                     |
| Portal       | `src/app/(portal)/portal/` and `src/components/layout/PortalShell.tsx`                                                                                                                                                   |
| Plan rules   | `src/lib/site-plan.ts` (dates in Colombo, day panel, weeks, `checkTaskInsideSite`), `validation/site-plan.ts`, `site-progress.ts`                                                                                        |
| Plan data    | `site-plan.service.ts`, `site-progress.service.ts`, `site-work.service.ts` (who may work on a site, My sites, file access)                                                                                               |
| Plan screens | `src/components/site-work/` (`PlanPanel`, `ProgressPanel`, `PlanDayPanel`, `PlanWeeks`, `ProgressFeed`), site detail tabs, `src/app/(app)/my-sites/`, portal site page                                                   |
| Plan actions | admin only: `(app)/sites/actions.ts`; shared with the supervisor: `(app)/site-work/actions.ts`                                                                                                                           |
| Tests        | `client-role-locked.test.ts`, `portal*.int.test.ts`, `payment-request.int.test.ts`, `files.int.test.ts`, `site-plan.int.test.ts`, `site-progress.int.test.ts`, `site-work.int.test.ts`, `user-employee-link.int.test.ts` |

## Rules

- Role `CLIENT` + `users.clientId` (DB check: CLIENT has a client, staff has none). One client
  may have several sign-ins. Created, reset and disabled on the client's page only (the Users
  screen hides them).
- **Password**: generated (`generatePassword`, `crypto.randomInt`, 14 chars, no look-alikes),
  returned once in the action's answer (shown with Copy and a print sheet), only the argon2 hash
  is stored, never audited or logged. `mustChangePassword` is set; the client lands on
  `/portal/account/password` first.
- **Policy**: `isRoleAllowed(role, [])` means any staff role, never CLIENT. CLIENT passes only a
  list that names CLIENT. ADMIN does not pass a portal-only list, so `requireClient` needs
  role CLIENT with a clientId. `(app)/layout.tsx` redirects a CLIENT to `/portal`.
  Test: `src/app/client-role-locked.test.ts` reads every guard in `src/app`.
- **Scope**: every portal query has `clientId = <session's clientId>` in SQL. A site of another
  client is "not found" (404), never 403. Never take a client id from a form.
- **Files**: `GET /api/files/[id]` lets a CLIENT read only photos of their sites, slips of their
  payments and requests, and a payment slip they uploaded and not yet sent
  (`clientCanReadFile`); anything else is 404. Upload for a CLIENT: purpose `PAYMENT_SLIP` only.
  A request's slip must be one that user uploaded and no request has used.
- **Payment request** (`client_payment_requests`): SUBMITTED, APPROVED, REJECTED. The client may
  pick a stage or extra work; the admin confirms or changes it on approve. Approve locks the
  request row (`FOR UPDATE`), then calls `recordPaymentTx` in the same transaction (site lock,
  outstanding and stage checks, RCPT number). If the rules refuse, the request stays SUBMITTED.
  Reject needs a reason (3 to 300 chars) the client sees; the client may send a new request.
  Voiding the payment later keeps the request APPROVED and the portal shows it as cancelled.
  At most 5 waiting requests per site.
- Dashboard "Needs attention" lists waiting requests; menu item "Payment requests".

## Work plan and daily progress (phase 2, 2026-11-28)

- **Plan** (`site_plan_tasks`): title, details, start and end date (a one-day task has both the
  same), sort order, `doneAt` + `doneByName`. The admin adds, changes and removes tasks
  (a task must lie inside the site's start and expected end dates when they are set). The admin
  **and the site's supervisor** mark a task done or undo it; doing the same again changes
  nothing. Weeks count from the site start date, or from the first task when there is no start
  date or a task starts earlier. A task is listed in every week it touches.
- **Day panel**: yesterday, today, tomorrow by the Colombo date (`colomboToday`). A task is in a
  day when its range covers it. "Today" comes from the server so the page is stable.
- **Daily progress** (`site_daily_progress`): one live record per site per day (partial unique
  index; a lost race gives the "already a record" error on the date). Date not in the future
  (Colombo), description 3 to 1000 characters, labourer count 0 to 999, up to 10 photos
  (`PROGRESS_PHOTO`). The count starts from attendance PRESENT + HALF_DAY at that site that day
  (`defaultLabourCount`) and can be changed. Added and changed by the admin, and by a supervisor
  on their own sites; only the admin removes a day. The date and the site of a saved day do not
  change. `savedByName` is for staff screens only.
- **Who is "the supervisor"**: a user with role SITE_SUPERVISOR and `users.employeeId` = the
  site's `supervisorId`, account enabled, employee still ACTIVE. Decided in SQL on every call
  (`ACTIVE_SUPERVISOR` in `site-work.service.ts`); nothing is kept in the session. A site that is
  not theirs is "not found".
- **Supervisor access, and only this**: `/my-sites` (list), `/my-sites/[id]` (plan: tick tasks;
  daily progress: add and change), the account pages, `/api/files` for progress photos.
  `/dashboard` sends a supervisor to `/my-sites`; their menu is "My sites" only; sign-in and
  `safeNext` keep them in `/my-sites` and `/account`. They see no money. The scan test
  (`client-role-locked.test.ts`) fails when any other page, action or route admits a supervisor:
  `isRoleAllowed(role, [])` is still "any staff role", so a new file with an empty list must be
  added to its allow-lists on purpose.
- **Files**: a CLIENT reads progress photos of their sites; a SITE_SUPERVISOR reads only progress
  photos on records of their sites and their own fresh uploads, and uploads only `PROGRESS_PHOTO`
  (with a linked, active employee). Photos on a record must be `PROGRESS_PHOTO`; a supervisor may
  attach only ones they uploaded or that are already on the record.
- **Portal shape** (tested): a task has title, details, dates, `done`, `doneAt` (no name); a day
  has id, date, description, count, photo ids. Never a worker name, `savedByName` or
  `doneByName`.

## Open work

- Live test of phase 2 (needs the owner to run the two new migrations on dev first).
- A supervisor cannot yet see the site's other details (money is hidden on purpose).
- The portal shows every day of progress (no paging); fine for a 3-month project.

- No email or SMS: credentials are handed over by the admin (screen, copy, print).
- A client can upload slips that are never sent (orphan files); no clean-up job yet.
- Portal pages are English only (same as the app).
