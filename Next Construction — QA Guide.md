# Next Construction — QA Guide

Nov 26, 2026 · @SpotLight · updated 28/11/2026 (client portal, work plan, daily progress)

## About this guide

This guide is the full manual test plan for the Next Construction internal app: every screen, business rule and money flow, written as test cases the QA team can run in order. It covers employees, clients, sites, machinery, attendance, payroll, suppliers, site costs, the dashboard, admin lists, sign-in and security, and the client portal with the work plan, daily progress and the supervisor's My sites.

**Out of scope:** load and stress testing, the public company website, and production data (never test on production).

**How to use it**

1. Set up the test environment and accounts (next section).
2. Run the general checks once per release, then each module's cases in the order given — later modules use records made in earlier ones.
3. Run the end-to-end scenarios and the regression checklist before every release.
4. Log every failure as a defect (format at the end).

**Test case format**

| Column   | Meaning                                                                                           |
| -------- | ------------------------------------------------------------------------------------------------- |
| ID       | Module code + number, e.g. PAY-07. Quote it in defects.                                           |
| Test     | What is being checked                                                                             |
| Steps    | What to do, in order                                                                              |
| Expected | What must happen. Anything else is a defect.                                                      |
| Priority | P1 = money, data loss or security (blocks release) · P2 = a rule or screen broken · P3 = cosmetic |

Name every record you create with the prefix **QA-** (e.g. "QA-Site Kandy") so it can be found and cleaned up.

## Environments, accounts and test data

QA tests on a non-production copy of the app with its own database; production holds real company data and is never used for testing.

| Environment | Used by               | Data                               | QA may use it?                         |
| ----------- | --------------------- | ---------------------------------- | -------------------------------------- |
| Development | Developer, daily work | Demo data (`npm run db:seed:demo`) | Yes, when the developer shares the URL |
| Test        | Automated tests       | Throwaway, wiped every run         | No (machines only)                     |
| Production  | Company staff         | Real data                          | **Never**                              |

Open question: the URL of the QA copy, and whether QA gets its own copy, is to be confirmed by the developer.

**Accounts** (the developer creates them and sends passwords privately, never in this doc):

| Account                        | Role               | Expected access                                                                                |
| ------------------------------ | ------------------ | ---------------------------------------------------------------------------------------------- |
| qa.admin                       | Admin              | Everything                                                                                     |
| qa.viewer                      | Site Supervisor    | Not linked to an employee: lands on My sites with no sites; every other page shows "No access" |
| qa.supervisor, QA client A/B   | Supervisor, Client | See "Client portal, work plan and daily progress"                                              |
| A new user made during testing | Any                | Must change the temporary password at first sign-in                                            |

**Demo data** gives about 23 employees, several clients and sites, machines, attendance, pay runs and 43 deliveries, so lists, filters and the dashboard have something to show.

**Browsers and devices:** latest Chrome, Edge and Safari on a computer; Chrome on Android and Safari on iPhone at phone width (about 375 px).

**Formats used everywhere:** money in LKR (e.g. Rs 1,250.00), dates DD/MM/YYYY, time zone Asia/Colombo (Sri Lanka).

## General checks (every screen)

Run these once on each list, form and detail page; a failure on any screen is a defect against that screen.

| ID     | Test                       | Steps                                                            | Expected                                                                                              | Priority |
| ------ | -------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | -------- |
| GEN-01 | Money format               | Open any page that shows an amount                               | Shown as Rs 1,250.00: "Rs", comma thousands, always 2 decimals                                        | P2       |
| GEN-02 | Date format                | Open any page with dates                                         | DD/MM/YYYY everywhere, Sri Lanka time                                                                 | P2       |
| GEN-03 | Money input                | Type 2500, 2500.5, 2500.55, 2500.555, abc, -100 in a money field | First three accepted; the rest show "Enter an amount like 2500 or 2500.50"                            | P1       |
| GEN-04 | Required fields            | Save a form empty                                                | Each required field shows its own red message; nothing saved                                          | P2       |
| GEN-05 | Server errors on fields    | Break a rule only the server checks (e.g. duplicate NIC)         | Message appears under that field, not only as a pop-up                                                | P2       |
| GEN-06 | Save feedback              | Save any form correctly                                          | Green message; the list or page shows the new values without a manual reload                          | P2       |
| GEN-07 | Confirm before delete/void | Click any Delete, Void or Cancel                                 | A confirm box appears; choosing Cancel changes nothing                                                | P1       |
| GEN-08 | List search                | Type part of a name or number in the list search                 | List narrows to matches; clearing it shows all                                                        | P2       |
| GEN-09 | List filters               | Open Filters, apply each filter, then clear                      | Only matching rows; clearing restores; date range ignores half-typed dates                            | P2       |
| GEN-10 | Sorting and paging         | Sort by each column; change page and page size                   | Order changes correctly; page numbers and totals stay right                                           | P3       |
| GEN-11 | Excel export               | Export a filtered list                                           | File opens in Excel with the same rows and columns as the screen                                      | P2       |
| GEN-12 | History                    | Edit a record, open its history                                  | Shows who, when, and each field from → to                                                             | P2       |
| GEN-13 | Phone width                | Open the page at 375 px wide                                     | No sideways scroll; dialogs open full screen; menu opens from the button                              | P2       |
| GEN-14 | Keyboard                   | Use only Tab, Enter, Esc on a form and a dialog                  | Every control reachable and labelled; Esc closes dialogs; "Skip to content" link appears on first Tab | P3       |
| GEN-15 | Page not found             | Open /sites/not-a-real-id                                        | Friendly "not found" page, menu still there                                                           | P3       |
| GEN-16 | Error page                 | Developer triggers a server error                                | Friendly error page with a Reference code and "Try again"; no technical details                       | P2       |
| GEN-17 | Loading                    | Move between pages on a slow connection                          | A loading skeleton shows at once; no blank screen                                                     | P3       |
| GEN-18 | Text and spelling          | Read labels and messages                                         | Plain English, no typos, no placeholder text                                                          | P3       |

## Sign-in, sessions and users

Sign-in accepts a username or an email; 5 wrong passwords lock the account for 15 minutes, and a session lasts 7 days after last use (30 days at most).

| ID         | Test                     | Steps                                                                                                                                | Expected                                                                                                                       | Priority |
| ---------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ | -------- |
| AUTH-01    | Sign in with username    | Enter qa.admin and the password                                                                                                      | Dashboard opens; your name in the account menu                                                                                 | P1       |
| AUTH-02    | Sign in with email       | Use the account's email instead                                                                                                      | Same as AUTH-01                                                                                                                | P2       |
| AUTH-03    | Wrong password           | Enter a wrong password                                                                                                               | "Incorrect username/email or password." (does not say which one is wrong)                                                      | P1       |
| AUTH-04    | Unknown user             | Enter a username that doesn't exist                                                                                                  | Same message as AUTH-03, same speed                                                                                            | P1       |
| AUTH-05    | Account lockout          | Enter a wrong password 5 times                                                                                                       | 6th try: "Too many failed attempts. Try again in 15 minutes." even with the right password; Security log shows ACCOUNT\_LOCKED | P1       |
| AUTH-06    | Lockout ends             | Wait 15 minutes, sign in correctly                                                                                                   | Works                                                                                                                          | P2       |
| AUTH-07    | Disabled account         | Admin disables a user; that user signs in                                                                                            | "This account is disabled. Please contact an administrator."                                                                   | P1       |
| AUTH-08    | Pages need sign-in       | Signed out, open /employees directly                                                                                                 | Sent to the sign-in page                                                                                                       | P1       |
| AUTH-09    | Stay signed in           | Sign in, leave the tab open 20 minutes, then use the app                                                                             | Still works, no sign-in asked (access renews every 15 minutes)                                                                 | P1       |
| AUTH-10    | Sign out                 | Account menu → Sign out, then press Back                                                                                             | Sign-in page; Back does not show private data                                                                                  | P1       |
| AUTH-11    | My sessions              | Sign in on two browsers; open My sessions                                                                                            | Both listed with device, IP, sign-in and last-active time; "This device" marked                                                | P2       |
| AUTH-12    | Sign out one device      | In browser A, sign out browser B's session                                                                                           | B is signed out on its next click                                                                                              | P1       |
| AUTH-13    | Sign out everywhere      | Click "Sign out everywhere" and confirm                                                                                              | Every browser, this one included, is signed out                                                                                | P1       |
| AUTH-14    | Change password          | Account → Password: wrong current password; then 9 characters; then the same as the current one; then mismatched confirm; then valid | Each error shown on its field; valid change succeeds and other devices are signed out                                          | P1       |
| AUTH-15    | Non-admin access         | Sign in as qa.viewer, open each menu page by URL                                                                                     | "No access" page each time; menu hides admin-only items                                                                        | P1       |
| USR-01     | Create user              | Admin → Users → New with a 10+ character temporary password                                                                          | User listed; at first sign-in they must change the password before anything else                                               | P1       |
| USR-02     | Duplicate username/email | Create a second user with the same username or email                                                                                 | Error on that field                                                                                                            | P2       |
| USR-03     | Reset password           | Admin resets a user's password                                                                                                       | That user is signed out everywhere and must change it at next sign-in                                                          | P1       |
| USR-04     | Change role              | Change a user's role                                                                                                                 | The user is signed out everywhere; new role applies at next sign-in                                                            | P1       |
| USR-05     | Own account limits       | Admin tries to change their own role, or disable themselves                                                                          | Refused: "You cannot change your own role." / "You cannot disable your own account."                                           | P1       |
| USR-06     | Last admin               | With only one active Admin, try to demote or disable them (using a second admin account)                                             | Refused: "There must always be at least one active Admin."                                                                     | P1       |
| SEC-LOG-01 | Security log             | Admin → Security log after AUTH-03 to AUTH-07                                                                                        | Failed sign-ins, lockout and denied access listed with time, user and IP; can filter                                           | P2       |

## Employees

An employee needs a valid, unique Sri Lankan NIC, must be at least 18, and gets a number EMP-… automatically; status is Active, Inactive or Left.

| ID     | Test                       | Steps                                                                      | Expected                                                                          | Priority |
| ------ | -------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | -------- |
| EMP-01 | Create employee            | Employees → New; fill every required field; type Daily wage, pay rate 3000 | Saved with number EMP-…; shows in the list and detail page                        | P1       |
| EMP-02 | NIC formats                | Try 853400937V, 198534000937, 12345, ABCDEFGHIJ                            | First two accepted; others: "Enter a valid NIC (e.g. 853400937V or 198534000937)" | P1       |
| EMP-03 | Duplicate NIC              | Create a second employee with EMP-01's NIC                                 | Error on NIC naming the existing employee (number and name)                       | P1       |
| EMP-04 | Minimum age                | Birth date making them 17                                                  | "Employees must be at least 18 years old"                                         | P1       |
| EMP-05 | Province and district      | Pick a district outside the chosen province                                | "\<district> is not in \<province> Province"                                      | P2       |
| EMP-06 | Pay rate required          | Pay rate 0 or empty                                                        | "Enter the pay rate"                                                              | P1       |
| EMP-07 | Employment types           | Create one each: Daily wage, Monthly, Contract                             | All save; type shows on detail and list                                           | P2       |
| EMP-08 | Bank details pair          | Enter bank but no account number, then account only, then 5 digits         | "Enter both the bank and the account number"; account must be 6–20 digits         | P2       |
| EMP-09 | Emergency contact pair     | Enter only the name                                                        | "Enter both the name and the phone number"                                        | P3       |
| EMP-10 | Phones                     | Add several phones; enter a wrong number                                   | Valid Sri Lankan numbers saved; wrong one shows an error                          | P2       |
| EMP-11 | Photo upload               | Upload a JPG, then a 6 MB image, then a .exe renamed .jpg                  | JPG saved and shown; big file and fake image refused                              | P1       |
| EMP-12 | Status Left                | Set Left without a date; then a date before the join date; then valid      | "Enter the date they left"; "Cannot be before the join date"; then saved          | P2       |
| EMP-13 | Do not rehire              | Tick do-not-rehire without a reason                                        | "Give a reason"                                                                   | P3       |
| EMP-14 | Leave while assigned       | Employee assigned to a site with no end date → set Left                    | Refused until the assignment is ended                                             | P1       |
| EMP-15 | Join date after attendance | Employee with attendance on 10th → change join date to the 15th            | Refused (join date can't move after first attendance)                             | P1       |
| EMP-16 | Archived type              | Archive an employee type (Admin lists), then create an employee            | Archived type not offered; existing employees keep it                             | P2       |
| EMP-17 | Delete                     | Delete a new employee with no history; then one with attendance            | First deleted; second refused (set status instead)                                | P1       |
| EMP-18 | List and filters           | Search by name, number, NIC; filter by status and type                     | Correct rows only                                                                 | P2       |
| EMP-19 | Detail tabs                | Open an employee with history                                              | Sites, attendance and pay tabs show their records; history shows edits            | P2       |

## Clients, sites and client payments

A site belongs to one client and has a contract value split into payment stages that must add up exactly; client payments can never exceed what is still owed. Every money case here is P1.

**Clients**

| ID     | Test                | Steps                                                                                | Expected                                                                                                      | Priority |
| ------ | ------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- | -------- |
| CLI-01 | Local individual    | New client: Individual, Local, with NIC, province, district, city                    | Saved as CLI-…; list shows first + last name                                                                  | P1       |
| CLI-02 | Local company       | Company, Local, no company name                                                      | "Enter the company name"; with it, saved and listed by company name                                           | P2       |
| CLI-03 | Local needs address | Local client without province, district or city                                      | Each field asks to be filled                                                                                  | P2       |
| CLI-04 | Foreign individual  | Foreign, country Sri Lanka; then another country, no passport; then passport "AB 12" | "Choose the client's country (not Sri Lanka)"; "Enter the passport number"; "Letters and numbers only (5–20)" | P2       |
| CLI-05 | Delete              | Delete a client with no sites; then one with a site                                  | First deleted; second refused                                                                                 | P1       |

**Sites**

| ID      | Test                           | Steps                                                                                        | Expected                                                                                                  | Priority |
| ------- | ------------------------------ | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------- |
| SITE-01 | Create site                    | New site for QA client, contract value 1,000,000, contract type that includes materials      | Saved as SITE-…, status Not started                                                                       | P1       |
| SITE-02 | Contract value                 | Contract value 0                                                                             | "Enter the contract value"                                                                                | P1       |
| SITE-03 | Dates                          | Expected end before start; status In progress with no start date; Completed with no end date | "Cannot be before the start date"; "Enter the date work started"; "Enter the date the work was completed" | P2       |
| SITE-04 | Complete with workers          | Site with an open worker assignment → Completed                                              | Refused, says workers are still assigned                                                                  | P1       |
| SITE-05 | Complete with machines         | Site holding a machine → Completed or Cancelled                                              | Warning shows how many machines stay; saves. The machine shows "Waiting to return" until moved out.       | P1       |
| SITE-06 | Change client after payment    | Site with a payment → change client                                                          | "This site already has client payments, so its client cannot change."                                     | P1       |
| SITE-07 | To labour-only with deliveries | Site with deliveries → change contract type to one without materials                         | Refused, says deliveries exist                                                                            | P1       |
| SITE-08 | Delete                         | Delete a new empty site; then one with payments or assignments                               | First deleted; second: set status to Cancelled instead                                                    | P1       |
| SITE-09 | Photos                         | Add site photos (JPG/PNG/WEBP up to 8 MB)                                                    | Shown in the gallery; larger or fake files refused                                                        | P2       |

**Payment plan and extra work** (site SITE-01, contract Rs 1,000,000.00)

| ID      | Test                           | Steps                                                           | Expected                                                                            | Priority |
| ------- | ------------------------------ | --------------------------------------------------------------- | ----------------------------------------------------------------------------------- | -------- |
| PLAN-01 | Percent stages must total 100% | Stages 30%, 30%, 30%                                            | "The stages add up to 90%. They must add up to 100%."                               | P1       |
| PLAN-02 | Percent plan                   | 30%, 30%, 40%                                                   | Saved: Rs 300,000.00 / 300,000.00 / 400,000.00                                      | P1       |
| PLAN-03 | Fixed amounts                  | Fixed 500,000 + 400,000                                         | Refused: total is Rs 900,000.00 but contract is Rs 1,000,000.00                     | P1       |
| PLAN-04 | Rounding                       | Contract 1,000,000.01 with 33.33% / 33.33% / 33.34%             | Saves; stage total equals the contract to the cent                                  | P1       |
| PLAN-05 | Paid stage protected           | Pay 100,000 on stage 1, then remove stage 1 or cut it to 50,000 | Refused: already has payments / would be less than paid                             | P1       |
| PLAN-06 | Contract cut below paid        | With Rs 300,000 received, set contract value 200,000            | "The client has already paid Rs 300,000.00. The contract cannot be less than that." | P1       |
| VAR-01  | Add extra work                 | Add extra work Rs 50,000                                        | Total due becomes contract + 50,000; outstanding rises by 50,000                    | P1       |
| VAR-02  | Remove paid extra work         | Pay against the extra work, then remove it                      | "Payments are linked to this extra work, so it cannot be removed."                  | P1       |

**Client payments**

| ID      | Test                    | Steps                                                                 | Expected                                                           | Priority |
| ------- | ----------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------ | -------- |
| CPAY-01 | Record cash payment     | Rs 300,000 cash against stage 1                                       | Receipt RCPT-…; received and outstanding update; stage shows paid  | P1       |
| CPAY-02 | More than stage balance | Rs 350,000 against a stage with 300,000 left                          | "…only has Rs 300,000.00 left to pay."                             | P1       |
| CPAY-03 | More than outstanding   | Amount above the site's outstanding                                   | "This is more than the client owes. Outstanding: …"                | P1       |
| CPAY-04 | Fully paid site         | Site with nothing outstanding → record any payment                    | "Nothing is outstanding on this site. Add the extra work first…"   | P1       |
| CPAY-05 | Cheque details          | Method Cheque without number, bank or date                            | Each field required                                                | P2       |
| CPAY-06 | Future date             | Payment date tomorrow                                                 | "Cannot be in the future"                                          | P2       |
| CPAY-07 | Payment slip            | Attach a PDF or image slip                                            | Opens from the payment row (signed-in users only)                  | P2       |
| CPAY-08 | Void payment            | Void CPAY-01 and confirm                                              | Marked Voided, stays in the list; received and outstanding go back | P1       |
| CPAY-09 | Void twice              | Void the same payment again                                           | "This payment is already voided."                                  | P2       |
| CPAY-10 | Two people at once      | Two admins in two browsers pay the last Rs 100,000 at the same moment | Only one succeeds; the other is told it is more than owed          | P1       |

## Machinery

A machine (number MCH-0001) is either in the store or on a site, and moves through fixed statuses; Lost and Disposed are final.

| From status    | Allowed next statuses                    |
| -------------- | ---------------------------------------- |
| Working        | Under repair, Broken, Missing, Disposed  |
| Under repair   | Working, Broken, Missing, Disposed       |
| Broken         | Working, Under repair, Missing, Disposed |
| Missing        | Working, Broken, Lost                    |
| Lost, Disposed | None (final)                             |

| ID     | Test                          | Steps                                                                                | Expected                                                                                                                         | Priority |
| ------ | ----------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | -------- |
| MCH-01 | Create machine                | Machines → New, category, location Store, meter Hours, reading 100                   | Saved as MCH-…, status Working, in Store                                                                                         | P1       |
| MCH-02 | Start on a site               | New machine with the Location list left empty; then a start date tomorrow            | "Choose the site"; "Cannot be in the future"                                                                                     | P2       |
| MCH-03 | Registration number           | Enter "cab-1234", then "!!"                                                          | First saved as CAB1234 (spaces and dashes removed, capitals); second: "Letters and numbers only, e.g. CAB-1234"                  | P2       |
| MCH-04 | Duplicate registration/serial | Use another machine's registration or serial number                                  | "This is already registered to another machine"                                                                                  | P2       |
| MCH-05 | Purchase and warranty dates   | Purchase date tomorrow; warranty before purchase                                     | "Cannot be in the future"; "Cannot be before the purchase date"                                                                  | P3       |
| MCH-06 | Meter without unit            | Meter None but a reading entered                                                     | "Choose hours or km first"                                                                                                       | P3       |
| MOV-01 | Move to site                  | Move MCH-01 from Store to an open site                                               | Location shows the site; history shows the move                                                                                  | P1       |
| MOV-02 | Move to same place            | Move it to the site it is already on                                                 | "The machine is already there"                                                                                                   | P3       |
| MOV-03 | Move back in time             | Move with a date before its last move                                                | "Cannot be before its last move (date)."                                                                                         | P2       |
| MOV-04 | Moved by                      | Choose an inactive or left employee as "moved by"                                    | "Choose an active employee"                                                                                                      | P3       |
| MOV-05 | Move to closed site           | Try to move to a Completed or Cancelled site                                         | Refused: "…Machines can only go to running sites."                                                                               | P2       |
| MNT-01 | Add repair                    | Maintenance type Repair, cost 5,000, today, meter 120; check "Charge cost to site"   | The machine's current site is suggested; saved; that site's Repairs cost rises by Rs 5,000.00; table shows it under "Charged to" | P1       |
| MNT-02 | Meter goes back               | Next maintenance with meter 110 (below 120)                                          | "The meter cannot go back. The last reading was 120."                                                                            | P2       |
| MNT-03 | Next service                  | Next service date before the service date; next meter below current                  | "Must be after the service date"; "Must be more than the current reading"                                                        | P3       |
| MNT-04 | No meter machine              | On a machine with meter None, enter a reading                                        | "This machine has no meter. Set hours or km on the machine first."                                                               | P3       |
| MNT-05 | No site charged               | Leave "Charge cost to site" empty (or add a repair while in the Store)               | Saved, "Charged to" shows a dash, no site's costs change                                                                         | P1       |
| MNT-06 | Which sites are offered       | Open the site list on the form; change the date to before the machine reached a site | Only sites the machine had been on by that date are offered                                                                      | P2       |
| STS-01 | Status menu                   | Open Change status for each status in the table above                                | Only the allowed next statuses are offered                                                                                       | P1       |
| STS-02 | Reason needed                 | Change to Broken, Missing, Lost or Disposed with no reason                           | "Give a reason"                                                                                                                  | P2       |
| STS-03 | Missing                       | Change to Missing without "last seen"                                                | "Where and when was it last seen?"                                                                                               | P2       |
| STS-04 | Found again                   | Missing → Working, found at Site with no site chosen                                 | "Choose the site"                                                                                                                | P2       |
| STS-05 | Final statuses                | Set Lost (or Disposed with a sale value); try to move, repair or change status       | All refused; no status options left                                                                                              | P1       |
| STS-06 | Future date                   | Status change dated tomorrow                                                         | "Cannot be in the future"                                                                                                        | P3       |
| MCH-07 | List filters                  | Filter by status, category, location, site                                           | Correct rows only                                                                                                                | P2       |

## Workforce: assignments and attendance

A worker can be on only one site at a time, attendance can only be marked on days they are assigned there, and a day becomes locked once it is in a pay run. Attendance drives wages, so wrong hours are P1.

**Day rules:** default 08:00–17:00 with a 60-minute break = 8 hours, no overtime. Overtime = worked time after the break minus 8 hours. Half day = half pay and never overtime (defaults to 08:00–12:00). Absent and Leave = no pay.

**Assignments**

| ID     | Test                        | Steps                                                                 | Expected                                                                           | Priority |
| ------ | --------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | -------- |
| ASG-01 | Assign workers              | Site → Workers → assign 2 active QA employees from today, no end date | Both listed on the site and on each employee's Sites tab                           | P1       |
| ASG-02 | Inactive employee           | Try to assign an Inactive or Left employee                            | "\<name> is inactive." / "…left."                                                  | P2       |
| ASG-03 | Before joining              | Start date before the employee's join date                            | "\<name> joined on \<date>; the assignment cannot start earlier."                  | P2       |
| ASG-04 | Overlap                     | Assign the same worker to another site for overlapping dates          | "\<name> is already on \<site> (\<dates>)."                                        | P1       |
| ASG-05 | Same moment                 | Two admins assign the same worker to two sites at once                | Only one succeeds; the other: "Someone else just assigned this worker…"            | P1       |
| ASG-06 | Move start past marked days | Worker marked on the 10th; change assignment start to the 12th        | "Attendance is already marked on …; the assignment must start on or before it."    | P1       |
| ASG-07 | End before marked days      | Set end date before a marked day                                      | "…the assignment must end on or after it."                                         | P1       |
| ASG-08 | Remove with attendance      | Delete an assignment with marked days                                 | "Attendance has been marked under this assignment. End it instead of removing it." | P1       |
| ASG-09 | Closed sites                | Try to assign to a Completed or Cancelled site                        | Not allowed                                                                        | P2       |

**Attendance** (Attendance page or Site → Attendance)

| ID     | Test              | Steps                                                                  | Expected                                                                                        | Priority |
| ------ | ----------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | -------- |
| ATT-01 | Normal day        | Present 08:00–17:00, break 60                                          | Worked 8:00, OT 0:00, full day                                                                  | P1       |
| ATT-02 | Overtime          | Present 08:00–18:30, break 60                                          | Worked 9:30, OT 1:30                                                                            | P1       |
| ATT-03 | Half day          | Half day                                                               | Times default to 08:00–12:00; OT 0:00 even if times are longer; half pay                        | P1       |
| ATT-04 | Absent / Leave    | Mark Absent, then Leave                                                | No times needed; no pay                                                                         | P1       |
| ATT-05 | Time checks       | Check-out before check-in; "8:5"; break 300; break longer than the day | "Must be after check-in"; "Use HH:MM"; "0–240 minutes"; "Break is longer than the time on site" | P2       |
| ATT-06 | Missing times     | Present with no check-in; past day with no check-out                   | "Enter the check-in time"; "Enter the check-out time" (today may stay open)                     | P2       |
| ATT-07 | Future date       | Pick tomorrow                                                          | "Attendance cannot be marked for a future date."                                                | P1       |
| ATT-08 | Not assigned      | Mark a day before the assignment start                                 | "Not assigned to this site on this date."                                                       | P1       |
| ATT-09 | Not employed      | Mark a day after the employee left                                     | "Not employed on this date (before joining or after leaving)."                                  | P1       |
| ATT-10 | Two sites one day | Worker marked at site A; mark again at site B the same day             | "Already marked at another site on this date."                                                  | P1       |
| ATT-11 | Paid day locked   | After a pay run covers the day, try to change it                       | Locked; "Already paid in PR-…. Cancel that pay run to change this day."                         | P1       |
| ATT-12 | Month grid        | Save the day sheet                                                     | Month grid on the same page updates at once                                                     | P2       |
| ATT-13 | Today status      | Mark one worker in, one done for the day, one not in                   | Chips show Working / Worked today / Not checked in                                              | P3       |
| ATT-14 | Dashboard counts  | After marking, open the Dashboard                                      | Workers assigned, present and marked today match                                                | P2       |

## Payroll (Wages): pay runs, advances, wage payments

A pay run pays everyone chosen for any date range up to 62 days, from their attendance; nobody can be paid twice for the same day, advances are taken back in full (never more than gross pay), and payments can never exceed what is owed. Every case here is P1 unless marked.

**How pay is worked out** (use these to check every amount by hand)

| Employment type | Basic pay                       | Overtime rate per hour (if no fixed OT rate) |
| --------------- | ------------------------------- | -------------------------------------------- |
| Daily wage      | Pay rate × paid days            | Pay rate ÷ 8 × 1.5                           |
| Contract        | Pay rate × paid days            | Pay rate ÷ 8 × 1.5                           |
| Monthly         | Monthly salary ÷ 30 × paid days | (Salary ÷ 30) ÷ 8 × 1.5                      |

Paid days: Present = 1, Half day = 0.5, Absent/Leave = 0. OT pay = OT hours × OT rate. If the employee has a fixed OT rate, that rate is used instead. Gross = basic + OT. Net = gross − advance taken back. No EPF/ETF is deducted (not in this version).

**Worked example (use in PAY-03):** daily wage Rs 3,000; 2 present days (one with 1 h OT) + 1 half day → 2.5 days × 3,000 = Rs 7,500.00; OT 1 h × 562.50 = Rs 562.50; gross Rs 8,062.50; advance Rs 2,000.00 taken back; net Rs 6,062.50.

| ID      | Test                      | Steps                                                                       | Expected                                                                                    | Priority |
| ------- | ------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | -------- |
| ADV-01  | Give advance              | Wages → Advances → give Rs 2,000 to a QA employee                           | Saved as ADV-…; shown as open                                                               | P1       |
| ADV-02  | Advance rules             | Give an advance to an Inactive employee; date before they joined            | "Only active employees can get an advance"; "Cannot be before they joined (date)"           | P1       |
| PAY-01  | Suggested start           | Wages → New pay run                                                         | Start date suggested after the last pay run                                                 | P2       |
| PAY-02  | Range limit               | Pick a 63-day range                                                         | Refused (62 days at most)                                                                   | P1       |
| PAY-03  | Create pay run            | Range covering the worked example days; choose the employee; work out wages | Line shows exactly the worked example; saved as PR-…                                        | P1       |
| PAY-04  | Split by site             | Employee worked at 2 sites in the range                                     | Line shows each site's share; shares add up to gross                                        | P1       |
| PAY-05  | Monthly employee          | Monthly salary Rs 60,000, 10 present days                                   | Basic Rs 20,000.00                                                                          | P1       |
| PAY-06  | Fixed OT rate             | Employee with fixed OT rate Rs 500, 2 h OT                                  | OT Rs 1,000.00                                                                              | P1       |
| PAY-07  | Advance bigger than gross | Advance Rs 10,000, gross Rs 8,062.50                                        | Taken back Rs 8,062.50, net Rs 0.00; Rs 1,937.50 of the advance stays open for the next run | P1       |
| PAY-08  | Nothing to pay            | Choose someone with no paid attendance in the range                         | "Someone you chose has no paid attendance in these dates…"                                  | P1       |
| PAY-09  | Paid twice                | New pay run overlapping PAY-03's dates for the same employee                | "\<name> is already paid for some of these dates in PR-…."                                  | P1       |
| PAY-10  | Same moment               | Two admins create overlapping pay runs for the same person at once          | Only one succeeds; the other is told to work out wages again                                | P1       |
| PAY-11  | Attendance locked         | Try to edit a day covered by PAY-03                                         | Locked (see ATT-11)                                                                         | P1       |
| WPAY-01 | Pay part                  | Pay Rs 3,000 on the line                                                    | Payment PAY-…; line Partly paid; balance Rs 3,062.50                                        | P1       |
| WPAY-02 | Overpay                   | Pay Rs 5,000 on that line                                                   | "This is more than is owed. Balance: Rs 3,062.50."                                          | P1       |
| WPAY-03 | Pay the rest              | Pay Rs 3,062.50                                                             | Line Paid; "already fully paid" if you try again                                            | P1       |
| WPAY-04 | Pay all remaining         | On a run with several unpaid lines, Pay all remaining                       | Every line Paid; then "Everyone in this pay run is already paid."                           | P1       |
| WPAY-05 | Void payment              | Void a wage payment                                                         | Marked Voided; line balance goes back up                                                    | P1       |
| PAY-12  | Cancel with payments      | Cancel a run that has payments                                              | "This pay run has N payments. Void them first, then cancel."                                | P1       |
| PAY-13  | Cancel run                | Void all its payments, then cancel                                          | Run Cancelled; attendance unlocks; advance taken back is open again                         | P1       |
| ADV-03  | Void recovered advance    | Void an advance that a pay run took back                                    | "A pay run has already taken this advance back. Cancel that pay run first…"                 | P1       |
| PAY-14  | Wages owed                | Dashboard and Wages page after WPAY-01                                      | Wages owed = net − paid on active runs; "late" after 7 days                                 | P1       |
| PAY-15  | Employee pay tab          | Open the employee's Pay tab                                                 | Runs, payments and advances match the above                                                 | P2       |

## Suppliers, deliveries and supplier payments

A delivery is one supplier bill to one site (items + transport); supplier payments fill the oldest open bills first and can never pay more than a bill's balance. Money cases are P1.

| ID      | Test                       | Steps                                                                                                       | Expected                                                                                              | Priority |
| ------- | -------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | -------- |
| SUP-01  | Create supplier            | Suppliers → New, type, name, city, phones                                                                   | Saved as SUP-…, Active                                                                                | P1       |
| SUP-02  | Duplicate                  | Same name and city as SUP-01 (any letter case)                                                              | "A supplier with this name in this city already exists (SUP-…)"                                       | P2       |
| SUP-03  | Drivers                    | Add a driver; edit; archive a driver used on a delivery; delete an unused one                               | Used driver can only be archived ("This driver is on delivery records…"); unused deleted              | P2       |
| SUP-04  | Inactive supplier          | Set SUP-01 Inactive, then record a delivery for it                                                          | "This supplier is inactive. Make them Active first."                                                  | P2       |
| SUP-05  | Delete                     | Delete a supplier with deliveries                                                                           | "This supplier has deliveries or payments. Mark them Inactive instead."                               | P1       |
| DEL-01  | Record delivery            | Deliveries → Record: SUP-01, a materials site, 10 × cement at Rs 2,500, transport Rs 3,000, bill no. QA-001 | Saved as DEL-…; items Rs 25,000.00 + transport Rs 3,000.00 = total Rs 28,000.00; status Unpaid        | P1       |
| DEL-02  | Labour-only site           | Record a delivery to a site whose contract type has no materials                                            | "This site's contract is “…”: the client supplies materials, so deliveries can't be recorded for it." | P1       |
| DEL-03  | Cancelled site             | Delivery to a Cancelled site                                                                                | "This site is cancelled."                                                                             | P2       |
| DEL-04  | Bill number reused         | Second delivery with bill no. QA-001                                                                        | "This bill number is already recorded (DEL-…)"                                                        | P1       |
| DEL-05  | Zero bill                  | All items 0 and transport 0                                                                                 | "The bill total must be more than 0"                                                                  | P1       |
| DEL-06  | Decimal quantities         | 2.5 cubes of sand at Rs 18,000                                                                              | Line Rs 45,000.00; quantity shown with its unit                                                       | P1       |
| DEL-07  | Wrong driver               | Pick a driver of another supplier                                                                           | "Choose one of this supplier's drivers"                                                               | P3       |
| DEL-08  | Paid now                   | Tick "paid now" with no amount; then more than the bill; then Rs 10,000 cash                                | "Enter the amount paid"; "More than the bill (Rs 28,000.00)"; then saved Partly paid                  | P1       |
| DEL-09  | Archived material          | Archive a material, then record a delivery                                                                  | Not offered; old deliveries keep it                                                                   | P2       |
| SPAY-01 | Oldest bill first          | Bills Rs 28,000 (older) and Rs 10,000; pay Rs 30,000                                                        | Split suggested: Rs 28,000 to the older, Rs 2,000 to the newer; saved as SPAY-…                       | P1       |
| SPAY-02 | Change the split           | Move Rs 1,000 from the older bill to the newer                                                              | Saved as entered; total still equals the payment                                                      | P1       |
| SPAY-03 | More than a bill           | Put more on a bill than its balance                                                                         | "More than this bill's balance (…)"                                                                   | P1       |
| SPAY-04 | Bill closed meanwhile      | Another admin pays the bill in full while your dialog is open; save yours                                   | "This bill is no longer open. Close and try again."                                                   | P1       |
| SPAY-05 | Void payment               | Void SPAY-01                                                                                                | Marked Voided; both bills back to their earlier balances                                              | P1       |
| DEL-10  | Void delivery with payment | Void a delivery that has payments                                                                           | "Payments are linked to this bill. Void them first."                                                  | P1       |
| DEL-11  | Void delivery              | Void a delivery with no payments                                                                            | Voided; stops counting in the site's materials cost and in amounts owed                               | P1       |
| SUP-06  | Supplier balance           | Open the supplier                                                                                           | Billed, paid and owed match the deliveries and payments above                                         | P1       |
| SUP-07  | Site materials tab         | Open the site's Materials tab                                                                               | Lists the site's deliveries and totals per material                                                   | P2       |

## Site costs, site report and dashboard

Each site's costs card adds labour, materials, transport and repairs, compares them with the budget, and shows profit and cash; every number must be checkable by hand from the records made in the earlier sections.

**How site figures are worked out**

| Figure      | Made of                                                                                |
| ----------- | -------------------------------------------------------------------------------------- |
| Labour      | Pay runs for this site + estimate of worked days not yet in a pay run (same pay maths) |
| Materials   | Delivery items to this site (not voided)                                               |
| Transport   | Delivery transport charges to this site                                                |
| Repairs     | Maintenance cost where this site was chosen in "Charge cost to site"                   |
| Total cost  | Labour + materials + transport + repairs                                               |
| Budget      | Near at 90% or more of the budget, Over above 100%; none if no budget is set           |
| Total due   | Contract value + extra work                                                            |
| Outstanding | Total due − client payments received                                                   |
| Profit      | Total due − total cost                                                                 |
| Cash        | Received − paid out (wages paid, supplier payments, repairs)                           |

| ID      | Test                           | Steps                                                                                                | Expected                                                                                                 | Priority |
| ------- | ------------------------------ | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | -------- |
| COST-01 | Estimated labour               | Mark attendance on a site, no pay run yet                                                            | Labour shows it as estimated, priced like a pay run                                                      | P1       |
| COST-02 | Estimate becomes pay run       | Create a pay run covering those days                                                                 | Estimate moves into pay-run labour; total labour unchanged (same rates)                                  | P1       |
| COST-03 | Materials and transport        | After DEL-01                                                                                         | Materials +Rs 25,000.00, transport +Rs 3,000.00                                                          | P1       |
| COST-04 | Voided delivery                | After DEL-11                                                                                         | That delivery no longer counts                                                                           | P1       |
| COST-05 | Repairs follow the chosen site | Record a repair charged to site A; move the machine away the same day; record one charged to no site | A keeps the first cost after the move; the second counts for no site                                     | P1       |
| COST-06 | Budget near                    | Budget so total cost is 90% of it                                                                    | Card shows Near (warning colour) and % used                                                              | P1       |
| COST-07 | Budget over                    | Cost above the budget                                                                                | Card shows Over; Dashboard counts the site under "over budget"                                           | P1       |
| COST-08 | No budget                      | Clear the budget                                                                                     | No budget level shown                                                                                    | P2       |
| COST-09 | Profit and cash                | Check the card against your own sums                                                                 | Profit and cash match the table above to the cent                                                        | P1       |
| COST-10 | Sites list columns             | Sites list cost columns and budget filter                                                            | Same figures as each site's card; filters return the right sites                                         | P2       |
| RPT-01  | Site report                    | Site → download report (Excel)                                                                       | One file with costs summary, labour runs, estimate, deliveries, payments, repairs; totals match the card | P1       |
| DSH-01  | Site counts                    | Open Dashboard                                                                                       | In progress / not started / on hold counts match the Sites list                                          | P2       |
| DSH-02  | Workers today                  | After marking today                                                                                  | Assigned, present and marked match the attendance pages                                                  | P2       |
| DSH-03  | Client outstanding             | Compare with all sites' outstanding                                                                  | Sum of positive outstanding amounts                                                                      | P1       |
| DSH-04  | Overdue stages                 | Payment stage with a past due date and money left                                                    | Listed with site, stage, due date and amount left; disappears when paid                                  | P1       |
| DSH-05  | Owed to suppliers              | Compare with suppliers' balances                                                                     | Total owed and number of suppliers owed match                                                            | P1       |
| DSH-06  | Wages owed and late            | Pay run older than 7 days still unpaid                                                               | Wages owed total, employees owed, and late count are right                                               | P1       |
| DSH-07  | Budget alerts                  | After COST-06/07                                                                                     | Near and over counts match                                                                               | P2       |
| DSH-08  | Running sites                  | Running sites table                                                                                  | Each open site with received % (capped at 100%) and its costs                                            | P2       |

## Admin lists, files and uploads

The six admin lists (Employee types, Site work types, Contract types, Supplier types, Materials, Machine categories) all work the same way: names are unique, archived values stay on old records but can't be chosen, and only unused values can be deleted.

| ID     | Test                 | Steps                                                                    | Expected                                                                            | Priority |
| ------ | -------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | -------- |
| LKP-01 | Add value            | In each list, add "QA-Value"                                             | Listed as Active; offered in its form (e.g. new employee type in the employee form) | P2       |
| LKP-02 | Duplicate name       | Add the same name again                                                  | "This name already exists"                                                          | P2       |
| LKP-03 | Required choice      | Contract type without "includes materials" choice; Material without unit | "Choose a value" (or the list's own message)                                        | P2       |
| LKP-04 | Archive              | Archive a value used by records                                          | Old records still show it; new forms don't offer it                                 | P2       |
| LKP-05 | Delete in use        | Delete a value used by any record                                        | Refused with the list's "in use" message                                            | P1       |
| LKP-06 | Delete unused        | Delete an unused value                                                   | Deleted after confirm                                                               | P3       |
| LKP-07 | Contract type effect | Contract type without materials on a site                                | Deliveries blocked for that site (see DEL-02)                                       | P1       |

**Files** (every upload field: employee photo and NIC copy, site and machine photos, maintenance and supplier bills, payment slips)

| Upload                                                  | Allowed types       | Max size  |
| ------------------------------------------------------- | ------------------- | --------- |
| Employee photo                                          | JPG, PNG, WEBP      | 5 MB      |
| Site photos, machine photos, daily progress photos      | JPG, PNG, WEBP      | 8 MB each |
| NIC copy, maintenance bill, supplier bill, payment slip | JPG, PNG, WEBP, PDF | 5 MB      |

| ID      | Test          | Steps                                       | Expected                                                  | Priority |
| ------- | ------------- | ------------------------------------------- | --------------------------------------------------------- | -------- |
| FILE-01 | Allowed file  | Upload one allowed file in each field       | Saved; preview or View link opens it                      | P2       |
| FILE-02 | Too large     | Upload a file just over the limit           | "The file is too large (max N MB)."                       | P2       |
| FILE-03 | Wrong type    | Upload a .docx, .gif or .txt                | "Upload a JPG, PNG or WEBP image." / "…or PDF file."      | P2       |
| FILE-04 | Fake file     | Rename a .txt or .exe to .jpg and upload    | Refused (content is checked, not the name)                | P1       |
| FILE-05 | Many photos   | Add more photos than the gallery allows     | "Only N photos are allowed; the extra ones were skipped." | P3       |
| FILE-06 | Private files | Copy a file's link, sign out, open the link | Refused / sent to sign-in; files are never public         | P1       |
| FILE-07 | Replace       | Replace an employee photo                   | New photo shown; old one no longer shown                  | P3       |

## Security, performance, accessibility and devices

Run these on the QA copy only; none of them may be tried against production.

**Security**

| ID     | Test                              | Steps                                                                                              | Expected                                                                                                                          | Priority |
| ------ | --------------------------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | -------- |
| SEC-01 | Sign-in flood                     | 11 sign-in attempts from one device within 15 minutes (any accounts)                               | 11th: "Too many sign-in attempts from this device. Please wait and try again."; logged as RATE\_LIMITED                           | P1       |
| SEC-02 | Role by URL                       | As qa.viewer, open every page URL and record URL (e.g. /payroll/\<id>)                             | "No access" every time; no data visible                                                                                           | P1       |
| SEC-03 | Script in text                    | Enter `<script>alert(1)</script>` and `<img src=x onerror=alert(1)>` in names, notes, descriptions | Shown as plain text everywhere (lists, detail, Excel); no pop-up                                                                  | P1       |
| SEC-04 | SQL-like input                    | Search for `' OR 1=1 --` and `%` in every list search                                              | Normal "no results" or matching rows; no error page                                                                               | P1       |
| SEC-05 | Cookies                           | Browser dev tools → Application → Cookies after sign-in                                            | nc\_at and nc\_rt are HttpOnly (nc\_rt only sent to /api/auth); nc\_csrf is readable on purpose; on the HTTPS copy all are Secure | P1       |
| SEC-06 | Other website                     | From another site's page, send a request to the app's /api (developer helps)                       | Refused (cross-site check) and logged as CSRF\_REJECTED                                                                           | P1       |
| SEC-07 | Page in a frame                   | Try to open the app inside an iframe on another page                                               | Blocked by the browser                                                                                                            | P2       |
| SEC-08 | Error details                     | Cause any error                                                                                    | No stack trace, SQL or file paths shown to the user                                                                               | P1       |
| SEC-09 | Old session after password change | Change password on device A                                                                        | Device B is signed out                                                                                                            | P1       |
| SEC-10 | Back button after sign-out        | Sign out, press Back several times                                                                 | No private data shown; any action asks to sign in                                                                                 | P1       |

**Performance** (targets to be confirmed with the developer; measure with demo data on a normal office connection)

| ID      | Test                       | Expected                      | Priority |
| ------- | -------------------------- | ----------------------------- | -------- |
| PERF-01 | Dashboard first load       | Usable within 3 seconds       | P2       |
| PERF-02 | Any list with filters      | Results within 2 seconds      | P2       |
| PERF-03 | Saving a form              | Confirmation within 2 seconds | P2       |
| PERF-04 | Excel export of 5,000 rows | File within 15 seconds        | P3       |
| PERF-05 | Site report                | File within 10 seconds        | P3       |

**Accessibility**

- [ ] Every page usable with keyboard only (Tab, Shift+Tab, Enter, Space, Esc)
- [ ] Focus is always visible
- [ ] Every field has a visible label; errors are read out with the field
- [ ] Text readable at 200% browser zoom with no lost content
- [ ] Status is never shown by colour alone (chips also carry words)

**Devices and browsers**

| Device                       | Browser               | Must work                                                |
| ---------------------------- | --------------------- | -------------------------------------------------------- |
| Windows or Mac computer      | Chrome, Edge (latest) | Everything                                               |
| Mac                          | Safari (latest)       | Everything                                               |
| Android phone (≈ 375–412 px) | Chrome                | Sign-in, attendance, dashboard, record lookups, payments |
| iPhone                       | Safari                | Same as Android                                          |
| Tablet (768 px)              | Chrome or Safari      | Everything; tables scroll inside their box               |

## Client portal, work plan and daily progress

Added 28/11/2026. Clients sign in to their own portal (`/portal`) to see their projects, the work plan, daily progress and payments, and to tell us about a payment with its slip. The admin approves or rejects each payment request; approval makes a normal client payment with a receipt. A Site Supervisor sees only **My sites** (`/my-sites`): the plan and daily progress of the sites they supervise. A client never sees worker names or any worker detail. Every money and access case here is P1.

Accounts for this part (the developer creates them; passwords are never written here):

| Account       | Role            | Set up                                                                                    |
| ------------- | --------------- | ----------------------------------------------------------------------------------------- |
| qa.admin      | Admin           | As before                                                                                 |
| QA client A   | Client          | Portal sign-in made in PORT-01 for client "QA-Client A", which has site "QA-Site A"       |
| QA client B   | Client          | A second client "QA-Client B" with its own site "QA-Site B" and portal sign-in            |
| qa.supervisor | Site Supervisor | Linked to employee "QA-Supervisor", who is the supervisor of QA-Site A (not of QA-Site B) |

**Portal sign-ins (admin, on the client page)**

| ID      | Test                       | Steps                                                                            | Expected                                                                                                         | Priority |
| ------- | -------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------- |
| PORT-01 | Create sign-in             | Clients → QA-Client A → Client portal access → Create sign-in, username qa-cli-a | "Give these to the client" shows the sign-in page, username and a generated password, with Copy, Copy all, Print | P1       |
| PORT-02 | Password shown once        | Close the box, reload the page                                                   | The password is not shown again; the row says "Must set a new password"                                          | P1       |
| PORT-03 | Print sheet                | Print in PORT-01                                                                 | Sheet "Your Next Construction portal sign-in" with name, sign-in page, username, password and the steps          | P3       |
| PORT-04 | Bad username / duplicate   | Username "a b", then "ab", then one already used                                 | Error on the username field each time                                                                            | P2       |
| PORT-05 | Inactive client            | Set a client Inactive, then Create sign-in                                       | "Only an active client can get a sign-in."                                                                       | P2       |
| PORT-06 | New password               | New password on the sign-in and confirm                                          | A new password is shown once; the old one stops working; the client is signed out everywhere                     | P1       |
| PORT-07 | Disable and enable         | Disable the sign-in while the client is signed in; then Enable                   | Client is signed out on the next click and can't sign in; after Enable they sign in with the current password    | P1       |
| PORT-08 | Not in Users               | Admin → Users                                                                    | Client sign-ins are not listed; they are managed only on the client page                                         | P3       |
| PORT-09 | Delete client with sign-in | Delete a client that has a portal sign-in                                        | Refused                                                                                                          | P2       |

**Client sign-in and access**

| ID      | Test                         | Steps                                                                                                         | Expected                                                                                                                | Priority |
| ------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------- |
| CPRT-01 | First sign-in                | In a private window sign in as qa-cli-a with the password from PORT-01                                        | "Choose a new password" first; after a valid change, My projects (`/portal`) opens                                      | P1       |
| CPRT-02 | Only own projects            | Look at My projects                                                                                           | Only QA-Client A's sites, each with status, Paid, Still to pay and a progress bar                                       | P1       |
| CPRT-03 | No staff pages               | As the client open /dashboard, /clients, /sites, /employees, /payroll, /payment-requests, /admin/users by URL | Sent back to My projects each time; no staff menu anywhere                                                              | P1       |
| CPRT-04 | Other client's project       | As client A open `/portal/sites/<QA-Site B id>`                                                               | "Project not found"                                                                                                     | P1       |
| CPRT-05 | Project page                 | Open QA-Site A                                                                                                | Contract value, extra work, total to pay, paid, still to pay, payment stages, receipts; amounts in Rs, dates DD/MM/YYYY | P1       |
| CPRT-06 | Admin can't use the portal   | As qa.admin open /portal                                                                                      | Not shown (the portal is for client sign-ins only)                                                                      | P2       |
| CPRT-07 | Sign out and change password | Client: Change password, then Sign out                                                                        | Works as AUTH-14 and AUTH-10                                                                                            | P2       |
| CPRT-08 | Phone width                  | Portal pages at 375 px                                                                                        | Readable, no sideways scrolling                                                                                         | P3       |

**Payment requests** (QA-Site A, contract Rs 1,000,000.00, stages 30% / 30% / 40%)

| ID      | Test                        | Steps                                                                              | Expected                                                                                                               | Priority |
| ------- | --------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | -------- |
| PREQ-01 | Send a request              | Client: I have paid → Rs 300,000, today, Bank transfer, stage 1, slip photo → Send | "Thank you. We will check your payment soon."; listed under My payment requests as "Waiting to be checked"             | P1       |
| PREQ-02 | Slip required               | Send without a slip                                                                | Error on the slip field                                                                                                | P1       |
| PREQ-03 | Amount and date rules       | Amount 0; amount with 3 decimals; date tomorrow                                    | Each refused on its field ("Cannot be in the future" for the date)                                                     | P1       |
| PREQ-04 | More than owed              | Amount above Still to pay                                                          | Refused at send                                                                                                        | P1       |
| PREQ-05 | Cheque details              | Method Cheque without number, bank or date                                         | Each field required                                                                                                    | P2       |
| PREQ-06 | Too many waiting            | Send 6 requests on one site without approving any                                  | The 6th: "You already have 5 requests waiting on this site. Please wait until they are checked."                       | P2       |
| PREQ-07 | Admin sees it               | Admin → Payment requests (and the dashboard)                                       | The request is listed as Waiting; dashboard shows it needs attention                                                   | P2       |
| PREQ-08 | Approve                     | Approve PREQ-01, keep stage 1                                                      | "Approved — receipt RCPT-…"; site payments show it; client sees Approved, the receipt, and Paid / Still to pay updated | P1       |
| PREQ-09 | Change the stage on approve | Client picks stage 2; admin changes "This pays" to stage 1 and approves            | Payment is recorded against stage 1                                                                                    | P1       |
| PREQ-10 | Approve more than owed      | Request for more than is now owed (after PREQ-08) → Approve                        | Refused in the dialog: "This is more than the client owes. Outstanding: …"; request stays Waiting                      | P1       |
| PREQ-11 | Cheque on approve           | A Cheque request → Approve                                                         | Dialog shows cheque number, bank and date; the payment carries them                                                    | P2       |
| PREQ-12 | Reject                      | Reject without a reason; then with "The slip is not readable"                      | Reason required; client sees "Not accepted" and "Reason: The slip is not readable"; client can send a new request      | P1       |
| PREQ-13 | Approve twice               | Two admins in two browsers approve the same request at the same moment             | Only one receipt; the other: "This request was already approved or rejected."                                          | P1       |
| PREQ-14 | Void after approve          | Void the receipt from PREQ-08 on the site                                          | Client sees "This receipt was cancelled. Please contact us."; Paid goes back                                           | P1       |
| PREQ-15 | Client can't be changed     | Site with a payment request → change the site's client                             | "This site has client payment requests, so its client cannot change."                                                  | P1       |

**Work plan** (admin on the site's Work plan tab; supervisor on My sites)

| ID     | Test                      | Steps                                                                                   | Expected                                                                                                                                                         | Priority |
| ------ | ------------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| WPL-01 | Add tasks                 | Add a one-day task for yesterday, one for today, one for tomorrow, and one for 7 days   | Listed by week ("Week N · from – to"), "This week" marked; one-day tasks show one date                                                                           | P2       |
| WPL-02 | Dates                     | Task ending before it starts; task before the site's start date; after its expected end | Each refused; the site-date messages name the site's date                                                                                                        | P2       |
| WPL-03 | Edit and remove           | Edit a task's title and dates; remove a task and confirm                                | Changes shown, also on the client's page; removed task gone everywhere                                                                                           | P2       |
| WPL-04 | Mark done                 | Mark a task done, then Undo                                                             | "Done by <name>, <date>"; after Undo "Not done yet"                                                                                                              | P2       |
| WPL-05 | Site dates vs tasks       | Move the site's start date after a task's date                                          | Refused: "The work plan task “…” is on …, outside these dates. Change or remove that task first."                                                                | P2       |
| WPL-06 | Client's view             | As client A open QA-Site A                                                              | Work plan by week (earlier weeks hidden behind "Show earlier weeks"); "Yesterday, today and tomorrow" shows the right tasks for Sri Lanka dates, with done state | P1       |
| WPL-07 | Delete a site with a plan | Delete a site that has plan tasks                                                       | Refused                                                                                                                                                          | P2       |

**Daily progress**

| ID     | Test                   | Steps                                                                            | Expected                                                                                                     | Priority |
| ------ | ---------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | -------- |
| DPR-01 | Count from attendance  | Mark 3 workers Present and 1 Half day on QA-Site A today; Add progress for today | Labourers pre-filled with 4: "4 marked present in attendance. Change it if it is not right."                 | P1       |
| DPR-02 | No attendance          | Add progress for a day with no attendance                                        | "No attendance is marked for this day. Enter the number."                                                    | P2       |
| DPR-03 | Save with photos       | Description, labourers 5, 2 photos → Save                                        | "Progress saved"; shown with "5 labourers" and the photos                                                    | P2       |
| DPR-04 | One record per day     | Add a second record for the same date                                            | "There is already a record for this date. Edit it instead."                                                  | P2       |
| DPR-05 | Future date            | Pick or type tomorrow's date                                                     | "Cannot be in the future"                                                                                    | P2       |
| DPR-06 | Photo limits           | More than 10 photos; a file over 8 MB; a PDF                                     | Refused as in FILE-02 / FILE-03 / FILE-05                                                                    | P2       |
| DPR-07 | Description hint       | Look under "What was done"                                                       | "The client can read this. Do not write the names of workers."                                               | P3       |
| DPR-08 | Client sees no workers | As client A open QA-Site A → Daily progress                                      | Date, description, labourer count and photos only; no worker, supervisor or staff names anywhere on the page | P1       |
| DPR-09 | Remove                 | Admin removes a day                                                              | Gone for the client too; the supervisor has no Remove button                                                 | P2       |

**Site Supervisor (My sites)**

| ID     | Test              | Steps                                                                                               | Expected                                                                                    | Priority |
| ------ | ----------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | -------- |
| SSV-01 | Link the employee | Admin → Users → qa.supervisor → Employee: QA-Supervisor; then try the same employee on another user | Saved; second time: "This employee already has an account."                                 | P1       |
| SSV-02 | Lands on My sites | Sign in as qa.supervisor                                                                            | My sites opens with only QA-Site A; the menu has only My sites; /dashboard goes to My sites | P1       |
| SSV-03 | No other pages    | Open /sites, /clients, /employees, /attendance, /payroll, /payment-requests, /admin/users by URL    | "No access" each time                                                                       | P1       |
| SSV-04 | Other site        | Open `/my-sites/<QA-Site B id>`                                                                     | "Page not found"                                                                            | P1       |
| SSV-05 | Work on own site  | Mark a task done; add today's progress with photos                                                  | Both saved; the admin and the client see them                                               | P1       |
| SSV-06 | Not linked        | A Site Supervisor user with no employee link signs in                                               | My sites: "No sites to show. Ask the admin to link your account…"                           | P2       |
| SSV-07 | Access ends       | Set QA-Supervisor's employee status Inactive (or remove them as the site's supervisor)              | On the next click QA-Site A is gone from My sites and its pages and photos are refused      | P1       |

**Portal files** (slips and progress photos are private)

| ID       | Test                       | Steps                                                                                      | Expected                               | Priority |
| -------- | -------------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------- | -------- |
| PFILE-01 | Client opens own files     | Client A opens their slip and a progress photo of QA-Site A                                | Shown                                  | P1       |
| PFILE-02 | Client opens others' files | Client A opens a link to QA-Site B's progress photo, a slip of client B, an employee photo | Not found                              | P1       |
| PFILE-03 | Supervisor files           | qa.supervisor opens a QA-Site B progress photo or an employee photo                        | Not found                              | P1       |
| PFILE-04 | Signed out                 | Copy a progress photo link, sign out, open it                                              | Refused / sent to sign-in (as FILE-06) | P1       |

## End-to-end scenarios, regression checklist and defect reporting

The three scenarios below follow real company work from start to finish; run all three before every release, then the regression checklist, and log every failure in the format at the end.

**Scenario A — a site from contract to final payment**

1. Create client QA-Client and site QA-Site (contract Rs 1,000,000.00, materials included, budget Rs 800,000.00).
2. Payment plan 30% / 30% / 40%; add extra work Rs 50,000.00.
3. Assign 2 workers; mark 5 days of attendance (one half day, one with OT).
4. Move a machine to the site; record a Rs 5,000.00 repair.
5. Record two deliveries; pay the supplier part of the amount.
6. Create a pay run for the 5 days; pay the workers in full.
7. Receive all three stages and the extra work from the client.
8. Check: costs card, site report and dashboard agree with your hand sums (labour, materials, transport, repairs, profit, cash, outstanding = Rs 0.00).
9. End the assignments, move the machine to the store, set the site Completed.

**Scenario B — mistakes and corrections**

1. Record a wrong client payment, void it, record the right one.
2. Create a pay run with a wrong day; void its payment, cancel the run, fix the attendance, run it again.
3. Record a delivery with the wrong quantity; void it (after voiding its payment) and record it again.
4. Check: every voided or cancelled item is still visible and marked, totals ignore them, and history shows who did each step.

**Scenario C — a client follows their project**

1. Admin creates QA-Client A, QA-Site A (contract Rs 1,000,000.00, stages 30% / 30% / 40%, supervisor QA-Supervisor) and a portal sign-in; links qa.supervisor to QA-Supervisor.
2. Admin enters a work plan of two weeks; the client signs in, sets a new password and sees the plan and the yesterday / today / tomorrow panel.
3. Mark attendance for 3 workers; qa.supervisor adds today's progress (count 3, photos) and marks today's task done.
4. Client sees today's progress (count and photos, no names) and the task done.
5. Client sends a Rs 300,000 payment with a slip for stage 1; admin approves it; client sees the receipt and Still to pay Rs 700,000.00.
6. Client sends a second request with a bad slip; admin rejects it with a reason; client sees the reason and sends a new one.
7. Check: site payments, the site's received total and the dashboard agree with the client's page; history shows who approved and rejected.

**Regression checklist** (every release, about 1 hour)

- [ ] AUTH-01, AUTH-05, AUTH-09, AUTH-13, AUTH-15
- [ ] GEN-01, GEN-03, GEN-07, GEN-11, GEN-13
- [ ] EMP-01, EMP-03, EMP-14
- [ ] PLAN-01, PLAN-05, CPAY-01, CPAY-03, CPAY-08
- [ ] STS-01, MNT-01, MOV-01
- [ ] ASG-04, ATT-02, ATT-03, ATT-10, ATT-11
- [ ] PAY-03, PAY-07, PAY-09, WPAY-02, PAY-12, PAY-13
- [ ] DEL-01, DEL-02, SPAY-01, SPAY-03, DEL-10
- [ ] COST-02, COST-05, COST-09, RPT-01, DSH-03, DSH-06
- [ ] FILE-04, FILE-06, SEC-02, SEC-03
- [ ] PORT-01, PORT-07, CPRT-03, CPRT-04, PREQ-08, PREQ-10, PREQ-12
- [ ] WPL-06, DPR-01, DPR-08, SSV-02, SSV-03, SSV-07, PFILE-02
- [ ] Scenario A, Scenario B and Scenario C

**Release rule:** no open P1 defects; P2 defects only with the developer's written OK.

**Defect report format**

| Field          | What to write                                                                |
| -------------- | ---------------------------------------------------------------------------- |
| Title          | Test ID + one line, e.g. "PAY-07: advance taken back is more than gross pay" |
| Priority       | P1 / P2 / P3 (as in the test case; raise it if data or money is wrong)       |
| Environment    | QA copy URL, browser and version, device, screen width                       |
| Account        | qa.admin, qa.viewer, qa.supervisor or the QA client (never write passwords)  |
| Steps          | Numbered, starting from sign-in, with the exact values typed                 |
| Expected       | Copied from the test case                                                    |
| Actual         | What happened, with any message word for word                                |
| Evidence       | Screenshot or screen recording; the error page's Reference code if shown     |
| Record numbers | e.g. SITE-0012, PR-0004, DEL-00031                                           |

Open questions for the developer: the QA copy's URL, who creates the QA accounts, and the final performance targets.
