# Next Construction — Full QA Report

**Date:** 27–28/11/2026 · **App:** http://localhost:3000 (development mode) · **Guide cases:** 232

## 1. Overall result

| Result     | Meaning                                            | P1  | P2  | P3  | Total |
| ---------- | -------------------------------------------------- | --- | --- | --- | ----- |
| Pass       | Checked and works                                  | 130 | 64  | 16  | 210   |
| Partly     | Only part was checked, or part differs             | 4   | 5   | 2   | 11    |
| Fail       | Checked and wrong                                  | 0   | 1   | 0   | 1     |
| Blocked    | The test setup could not do it                     | 1   | 6   | 3   | 10    |
| Can't test | The guide case cannot happen on screen             | 0   | 0   | 0   | 0     |
| Not tested | Nobody has run it                                  | 0   | 0   | 0   | 0     |
| No result  | In the earlier run, but no result was written down | 0   | 0   | 0   | 0     |
| **All**    |                                                    | 135 | 76  | 21  | 232   |

**Release:** one P2 defect is open (N17) and no P1; every numbered case has been run or marked blocked, but the app is **not ready to sign off**: the regression checklist and both end-to-end scenarios have not been run, and speed was measured on the development server only.

**Sources:** the P1 run of 27/11/2026 (`QA-P1-Results.md`), its second part and the P2 and P3 runs the same day, checks made while fixing defects (including the N4 and N11 fixes), test-database checks of USR-06 and the N13 fix, code reviews of the fixes, the site report and list export downloads, automated tests, the earlier results report of 26/11/2026, and a second pass on the Partly cases (27–28/11/2026).

## 2. Defects

| No. | Level | Problem                                                                                                                  | Case                   | Status                  |
| --- | ----- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------- | ----------------------- |
| D-1 | P1    | Saving failed (error 405) after the sign-in expired                                                                      | AUTH-09                | Fixed                   |
| D-2 | P1/P2 | Same-day machine move lost the repair cost                                                                               | COST-05                | Fixed                   |
| N5  | P1    | Password and form details could appear in the web address                                                                | —                      | Fixed, re-tested        |
| —   | P3    | Sign-in page mentioned EPF/ETF and payslips                                                                              | GEN-18                 | Fixed                   |
| N4  | P2    | Supplier payment error shows under the wrong bill                                                                        | SPAY-04                | Fixed, re-tested        |
| N6  | P2    | Edit forms: Save stayed greyed if a field was changed before the page was ready (from the N5 fix)                        | —                      | Fixed, re-tested        |
| N13 | P1    | Two admins disabling or demoting each other at the same moment leave no active admin                                     | USR-06                 | Fixed, re-tested        |
| N16 | P3    | List export file names take the date in UTC (day before from 00:00 to 05:30)                                             | GEN-11                 | **Open**                |
| N14 | P3    | Site report says "0% of budget used" when no budget is set                                                               | RPT-01                 | Fixed, re-tested        |
| N15 | P3    | Site report: "1 workers", two columns without 2-decimal format, file date in UTC                                         | RPT-01                 | Fixed, re-tested        |
| N11 | P2    | New machine: a hidden meter reading blocks Add machine with no message                                                   | MCH-06                 | Fixed, re-tested        |
| N10 | P3    | A next service reading below the last reading is saved when the meter box is empty                                       | MNT-03                 | **Open**                |
| N12 | P3    | A site's Workers tab shows old values after attendance is saved, until reload                                            | ATT-13                 | **Open**                |
| N7  | P3    | An employee can be saved as Active with a left date                                                                      | —                      | **Open**                |
| N9  | P3    | In the supplier payment dialog an old bill error stays after the amount changes                                          | —                      | **Open**                |
| N8  | P3    | A serial number differing only in letter case from another machine's is accepted                                         | MCH-04                 | **Open**                |
| N1  | P3    | Dates shown as 2026-11-16 in messages, history and the security log                                                      | GEN-02, EMP-15, MOV-03 | Fixed, re-tested        |
| N2  | P3    | Empty pay rate shows the money-format message                                                                            | EMP-06                 | **Open**                |
| N3  | P3    | Message says "1 material deliveries are"                                                                                 | GEN-18, SITE-07        | Fixed, re-tested        |
| D-3 | P3    | Messages differ from the guide (no case numbers given)                                                                   | —                      | **Open**, not confirmed |
| R-1 | P2    | A sign-in refresh could block a user change; a sign-in could survive sign-out or a password reset (found in code review) | —                      | Fixed, test database    |
| R-2 | P3    | A refused sign-in was still recorded as a sign-in (found in code review)                                                 | —                      | Fixed, test database    |
| R-3 | P3    | Two wrong passwords at the same moment can count as one (found in code review)                                           | —                      | **Open**                |
| N17 | P2    | Record delivery does nothing, with no message, when Quantity is empty or not a number                                    | GEN-04                 | **Open**                |

## 3. Result by area

| Area                 | Pass | Partly | Fail | Blocked | Can't test | Not tested | No result | Total |
| -------------------- | ---- | ------ | ---- | ------- | ---------- | ---------- | --------- | ----- |
| General screens      | 15   | 1      | 1    | 1       | ·          | ·          | ·         | 18    |
| Sign-in and sessions | 15   | ·      | ·    | ·       | ·          | ·          | ·         | 15    |
| Users                | 6    | ·      | ·    | ·       | ·          | ·          | ·         | 6     |
| Security log         | 1    | ·      | ·    | ·       | ·          | ·          | ·         | 1     |
| Employees            | 17   | 1      | ·    | 1       | ·          | ·          | ·         | 19    |
| Clients              | 5    | ·      | ·    | ·       | ·          | ·          | ·         | 5     |
| Sites                | 8    | ·      | ·    | 1       | ·          | ·          | ·         | 9     |
| Payment plan         | 6    | ·      | ·    | ·       | ·          | ·          | ·         | 6     |
| Extra work           | 2    | ·      | ·    | ·       | ·          | ·          | ·         | 2     |
| Client payments      | 9    | ·      | ·    | 1       | ·          | ·          | ·         | 10    |
| Machines             | 6    | 1      | ·    | ·       | ·          | ·          | ·         | 7     |
| Machine moves        | 5    | ·      | ·    | ·       | ·          | ·          | ·         | 5     |
| Maintenance          | 5    | 1      | ·    | ·       | ·          | ·          | ·         | 6     |
| Machine status       | 6    | ·      | ·    | ·       | ·          | ·          | ·         | 6     |
| Assignments          | 9    | ·      | ·    | ·       | ·          | ·          | ·         | 9     |
| Attendance           | 14   | ·      | ·    | ·       | ·          | ·          | ·         | 14    |
| Advances             | 3    | ·      | ·    | ·       | ·          | ·          | ·         | 3     |
| Pay runs             | 15   | ·      | ·    | ·       | ·          | ·          | ·         | 15    |
| Wage payments        | 5    | ·      | ·    | ·       | ·          | ·          | ·         | 5     |
| Suppliers            | 7    | ·      | ·    | ·       | ·          | ·          | ·         | 7     |
| Deliveries           | 11   | ·      | ·    | ·       | ·          | ·          | ·         | 11    |
| Supplier payments    | 5    | ·      | ·    | ·       | ·          | ·          | ·         | 5     |
| Site costs           | 10   | ·      | ·    | ·       | ·          | ·          | ·         | 10    |
| Site report          | 1    | ·      | ·    | ·       | ·          | ·          | ·         | 1     |
| Dashboard            | 8    | ·      | ·    | ·       | ·          | ·          | ·         | 8     |
| Admin lists          | 7    | ·      | ·    | ·       | ·          | ·          | ·         | 7     |
| Files                | 2    | ·      | ·    | 5       | ·          | ·          | ·         | 7     |
| Security             | 7    | 3      | ·    | ·       | ·          | ·          | ·         | 10    |
| Performance          | ·    | 4      | ·    | 1       | ·          | ·          | ·         | 5     |

## 4. Failed and partly passed cases

| Case    | Test                          | Level | Result | Why                                                                                                                                                                                                                                                                                                                                                                                   |
| ------- | ----------------------------- | ----- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GEN-04  | Required fields               | P2    | Fail   | Record delivery with Quantity empty or not a number: no message anywhere, the button does nothing, error in the browser console (N17). New client, employee, site, machine, supplier, Add user, Change password and the six admin lists show their messages ("Confirm password" shows none while both password boxes are empty). Payment, maintenance and pay dialogs not yet checked |
| GEN-11  | Excel export                  | P2    | Partly | Employee list filtered by "QA": the file has the same 10 rows in the same order with matching values. Columns differ: no "Today" column, extra detail (NIC, join date and others). Read from the file, not opened in Excel                                                                                                                                                            |
| EMP-06  | Pay rate required             | P1    | Partly | Rate 0 correct; empty rate shows a different message (N2)                                                                                                                                                                                                                                                                                                                             |
| MCH-04  | Duplicate registration/serial | P2    | Partly | Duplicate registration and serial refused, naming the machine; the same serial in other letter case was accepted (N8)                                                                                                                                                                                                                                                                 |
| MNT-03  | Next service                  | P3    | Partly | Both messages shown when a meter reading is entered; with the meter box empty, a next reading of 100 h under the last reading of 120 h was saved (N10); cleared by a second service entry                                                                                                                                                                                             |
| SEC-03  | Script in text                | P1    | Partly | Script and image-tag text in a machine's name, brand, notes, condition and repair (description, shop) shows as plain text on the detail page, maintenance table, history, machine list and security log; no pop-up. Excel not checked (needs a download)                                                                                                                              |
| SEC-05  | Cookies                       | P1    | Partly | nc_at, nc_rt HttpOnly; nc_rt only /api/auth; nc_csrf readable. Secure flag is set only in production, not testable here                                                                                                                                                                                                                                                               |
| SEC-08  | Error details                 | P1    | Partly | Bad requests give plain messages with no technical detail. A real server error page needs a production build                                                                                                                                                                                                                                                                          |
| PERF-01 | Dashboard first load          | P2    | Partly | Development server only: dashboard loaded in 0.3-0.8 s, first paint 2.5-2.7 s (target 3 s). Not measured on a production build or live data                                                                                                                                                                                                                                           |
| PERF-02 | Any list with filters         | P2    | Partly | Development server only: search on Sites 1.4 s, Employees 0.6 s, Deliveries 0.6 s (target 2 s). Not measured on a production build or live data                                                                                                                                                                                                                                       |
| PERF-03 | Saving a form                 | P2    | Partly | Development server only: "Supplier saved" 0.3 s, "Client saved" 0.2 s (target 2 s). Not measured on a production build or live data                                                                                                                                                                                                                                                   |
| PERF-05 | Site report                   | P3    | Partly | Development server only: the file was saved 0.3 s after the click (target 10 s), with a small amount of data                                                                                                                                                                                                                                                                          |

## 5. Blocked and cannot-test cases

| Case    | Test                       | Level | Result  | Why                                                                                                               |
| ------- | -------------------------- | ----- | ------- | ----------------------------------------------------------------------------------------------------------------- |
| GEN-16  | Error page                 | P2    | Blocked | Needs a server error on a production build                                                                        |
| EMP-11  | Photo upload               | P1    | Blocked | Waiting: a person must choose the files. Seen once: three pictures uploaded and previewed; the form was not saved |
| SITE-09 | Photos                     | P2    | Blocked | Waiting: a person must choose the file in the built-in browser; not run yet                                       |
| CPAY-07 | Payment slip               | P2    | Blocked | Waiting: a person must choose the file in the built-in browser; not run yet                                       |
| FILE-01 | Allowed file               | P2    | Blocked | Waiting: a person must choose the file in the built-in browser; not run yet                                       |
| FILE-02 | Too large                  | P2    | Blocked | Waiting: a person must choose the file in the built-in browser; not run yet                                       |
| FILE-03 | Wrong type                 | P2    | Blocked | Waiting: a person must choose the file in the built-in browser; not run yet                                       |
| FILE-05 | Many photos                | P3    | Blocked | Waiting: a person must choose the file in the built-in browser; not run yet                                       |
| FILE-07 | Replace                    | P3    | Blocked | Waiting: a person must choose the file in the built-in browser; not run yet                                       |
| PERF-04 | Excel export of 5,000 rows | P3    | Blocked | Needs a file download and 5,000 rows                                                                              |

## 6. Cases still to run

None. Every numbered case has been run or is marked blocked (section 5).

## 7. Checks outside the numbered cases

| Check                                           | Result     | Notes                                       |
| ----------------------------------------------- | ---------- | ------------------------------------------- |
| Scenario A: site from contract to final payment | Not tested | Not run from start to end                   |
| Scenario B: mistakes and corrections            | Not tested |                                             |
| Regression checklist                            | Not tested | Some of its cases passed one by one         |
| Accessibility checklist (5 points)              | Not tested |                                             |
| Chrome-based desktop browser                    | Partly     | Built-in browser only                       |
| Phone width (375 px)                            | Partly     | Earlier report, 9 pages; not on real phones |
| Edge, Safari, Android, iPhone, tablet           | Not tested | Needs real devices                          |

## 8. Every case

### General screens

| Case   | Test                       | Level | Result  | Notes                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------ | -------------------------- | ----- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GEN-01 | Money format               | P2    | Pass    | 101 amounts on 7 pages all "Rs 1,250.00" style                                                                                                                                                                                                                                                                                                                                                                   |
| GEN-02 | Date format                | P2    | Pass    | N1 fixed and re-tested: refusal messages, history and the security log show DD/MM/YYYY; history sentences saved before the fix keep the old format                                                                                                                                                                                                                                                               |
| GEN-03 | Money input                | P1    | Pass    | Budget field: 2500, 2500.5, 2500.55 accepted; 2500.555, abc, -100 refused with the money message                                                                                                                                                                                                                                                                                                                 |
| GEN-04 | Required fields            | P2    | Fail    | Record delivery with Quantity empty or not a number: no message anywhere, the button does nothing, error in the browser console (N17). New client, employee, site, machine, supplier, Add user, Change password and the six admin lists show their messages ("Confirm password" shows none while both password boxes are empty). Payment, maintenance and pay dialogs not yet checked                            |
| GEN-05 | Server errors on fields    | P2    | Pass    | Duplicate NIC message shown under the NIC field                                                                                                                                                                                                                                                                                                                                                                  |
| GEN-06 | Save feedback              | P2    | Pass    | Green "Client saved"; new note shown without reload                                                                                                                                                                                                                                                                                                                                                              |
| GEN-07 | Confirm before delete/void | P1    | Pass    | Void asks to confirm; Cancel changes nothing                                                                                                                                                                                                                                                                                                                                                                     |
| GEN-08 | List search                | P2    | Pass    | "QA-Dai" narrows to 2; clearing shows all 31                                                                                                                                                                                                                                                                                                                                                                     |
| GEN-09 | List filters               | P2    | Pass    | Filter options on employees, clients, sites, machines, suppliers, deliveries, pay runs, advances, users, security log, contract types and a site's payments gave the same row counts as the database; Reset and Clear all restore the list. Up to two options per filter on most lists. Date ranges checked on deliveries, pay runs, advances, security log and site payments; a half-typed date changes nothing |
| GEN-10 | Sorting and paging         | P3    | Pass    | Earlier report: column sorting                                                                                                                                                                                                                                                                                                                                                                                   |
| GEN-11 | Excel export               | P2    | Partly  | Employee list filtered by "QA": the file has the same 10 rows in the same order with matching values. Columns differ: no "Today" column, extra detail (NIC, join date and others). Read from the file, not opened in Excel                                                                                                                                                                                       |
| GEN-12 | History                    | P2    | Pass    | "Notes: — -> QA2 history test note" with who and when                                                                                                                                                                                                                                                                                                                                                            |
| GEN-13 | Phone width                | P2    | Pass    | Earlier report: 9 pages at 375 px                                                                                                                                                                                                                                                                                                                                                                                |
| GEN-14 | Keyboard                   | P3    | Pass    | Client form and Move dialog: every control reachable and labelled; Skip to content on first Tab works; Esc closes and focus returns                                                                                                                                                                                                                                                                              |
| GEN-15 | Page not found             | P3    | Pass    | "Page not found" with the menu and "Back to dashboard"                                                                                                                                                                                                                                                                                                                                                           |
| GEN-16 | Error page                 | P2    | Blocked | Needs a server error on a production build                                                                                                                                                                                                                                                                                                                                                                       |
| GEN-17 | Loading                    | P3    | Pass    | Server made slow by holding a database table for 12 s: the skeleton showed 0.16 s after the click, menu and header stayed, no blank screen, data after 10.9 s. The network itself was not slowed                                                                                                                                                                                                                 |
| GEN-18 | Text and spelling          | P3    | Pass    | N3 fixed and re-tested: "1 material delivery is recorded ..."                                                                                                                                                                                                                                                                                                                                                    |

### Sign-in and sessions

| Case    | Test                  | Level | Result | Notes                                                                                                                                                                                                      |
| ------- | --------------------- | ----- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AUTH-01 | Sign in with username | P1    | Pass   | Signed in with test accounts                                                                                                                                                                               |
| AUTH-02 | Sign in with email    | P2    | Pass   | Signed in with the email address; Dashboard opened                                                                                                                                                         |
| AUTH-03 | Wrong password        | P1    | Pass   | "Incorrect username/email or password."                                                                                                                                                                    |
| AUTH-04 | Unknown user          | P1    | Pass   | Same general message (speed not measured)                                                                                                                                                                  |
| AUTH-05 | Account lockout       | P1    | Pass   | 5th wrong try: "Too many failed attempts. Try again in 15 minutes."; the correct password is refused too; ACCOUNT_LOCKED recorded                                                                          |
| AUTH-06 | Lockout ends          | P2    | Pass   | live.viewer locked at 13:30; correct sign-in at 14:26 works (lock over)                                                                                                                                    |
| AUTH-07 | Disabled account      | P1    | Pass   | "This account is disabled. Please contact an administrator."                                                                                                                                               |
| AUTH-08 | Pages need sign-in    | P1    | Pass   | /employees sent to sign-in                                                                                                                                                                                 |
| AUTH-09 | Stay signed in        | P1    | Pass   | Client edit page left idle 26 minutes (10:26 to 10:52), then a note was saved and another page opened: saved, no sign-in asked; the session had been renewed                                               |
| AUTH-10 | Sign out              | P1    | Pass   | After sign-out, Back returns to sign-in                                                                                                                                                                    |
| AUTH-11 | My sessions           | P2    | Pass   | Both sessions listed with device, IP, times, "This device"                                                                                                                                                 |
| AUTH-12 | Sign out one device   | P1    | Pass   | The other session was signed out from My sessions (other device signed in outside the browser)                                                                                                             |
| AUTH-13 | Sign out everywhere   | P1    | Pass   | Sign out everywhere signed out this browser and the other session (other device signed in outside the browser)                                                                                             |
| AUTH-14 | Change password       | P1    | Pass   | "Current password is incorrect"; "Use at least 10 characters"; "Choose a password different from the current one"; "Passwords do not match"; each under its field. Valid change checked in the earlier run |
| AUTH-15 | Non-admin access      | P1    | Pass   | A Site Supervisor gets "No access" on every business page; menu shows Dashboard only                                                                                                                       |

### Users

| Case   | Test                     | Level | Result | Notes                                                                                                               |
| ------ | ------------------------ | ----- | ------ | ------------------------------------------------------------------------------------------------------------------- |
| USR-01 | Create user              | P1    | Pass   | A new user cannot leave the change-password page                                                                    |
| USR-02 | Duplicate username/email | P2    | Pass   | "This username is already taken"; "This email is already used by another user" (also in other letter case)          |
| USR-03 | Reset password           | P1    | Pass   | Reset signed the user out; a new password is required at next sign-in (other device signed in outside the browser)  |
| USR-04 | Change role              | P1    | Pass   | Role change signed the user out; new role at next sign-in (other device signed in outside the browser)              |
| USR-05 | Own account limits       | P1    | Pass   | "You cannot change your own role."; no Disable option on your own account                                           |
| USR-06 | Last admin               | P1    | Pass   | N13 fixed and re-tested on the test database: refused one at a time, and when two admins act at once one is refused |

### Security log

| Case       | Test         | Level | Result | Notes                                        |
| ---------- | ------------ | ----- | ------ | -------------------------------------------- |
| SEC-LOG-01 | Security log | P2    | Pass   | Entries show time, user and IP; search works |

### Employees

| Case   | Test                       | Level | Result  | Notes                                                                                                             |
| ------ | -------------------------- | ----- | ------- | ----------------------------------------------------------------------------------------------------------------- |
| EMP-01 | Create employee            | P1    | Pass    | EMP-0031 saved, shown on detail and in list                                                                       |
| EMP-02 | NIC formats                | P1    | Pass    | Both formats accepted; 12345, ABCDEFGHIJ refused with the NIC message                                             |
| EMP-03 | Duplicate NIC              | P1    | Pass    | "This NIC already belongs to EMP-0031 (QA-Daily Worker)"                                                          |
| EMP-04 | Minimum age                | P1    | Pass    | "Employees must be at least 18 years old" (shown on submit)                                                       |
| EMP-05 | Province and district      | P2    | Pass    | Differs: The district list only offers the province's districts; choosing a province clears an outside district   |
| EMP-06 | Pay rate required          | P1    | Partly  | Rate 0 correct; empty rate shows a different message (N2)                                                         |
| EMP-07 | Employment types           | P2    | Pass    | Daily EMP-0031, Contract EMP-0033, Monthly EMP-0034 saved; type shown on detail and list                          |
| EMP-08 | Bank details pair          | P2    | Pass    | "Enter both the bank and the account number" (either one missing); 5 digits: "Digits only (6–20)"                 |
| EMP-09 | Emergency contact pair     | P3    | Pass    | "Enter both the name and the phone number"                                                                        |
| EMP-10 | Phones                     | P2    | Pass    | Wrong second phone: "Enter a valid number..."; two valid phones saved                                             |
| EMP-11 | Photo upload               | P1    | Blocked | Waiting: a person must choose the files. Seen once: three pictures uploaded and previewed; the form was not saved |
| EMP-12 | Status Left                | P2    | Pass    | "Enter the date they left"; "Cannot be before the join date"; then saved as Left                                  |
| EMP-13 | Do not rehire              | P3    | Pass    | "Give a reason"                                                                                                   |
| EMP-14 | Leave while assigned       | P1    | Pass    | "This employee is still assigned to a site. End the assignment first (Sites tab)."                                |
| EMP-15 | Join date after attendance | P1    | Pass    | Refused; the message now shows the date as DD/MM/YYYY (N1 fixed)                                                  |
| EMP-16 | Archived type              | P2    | Pass    | Archived type QA2-Value not offered; EMP-0033 keeps it                                                            |
| EMP-17 | Delete                     | P1    | Pass    | New employee deleted; employee with attendance refused                                                            |
| EMP-18 | List and filters           | P2    | Pass    | Search by name, number, NIC; Left and Electrician filters return the right rows                                   |
| EMP-19 | Detail tabs                | P2    | Pass    | Sites, attendance, pay and history tabs show the records                                                          |

### Clients

| Case   | Test                | Level | Result | Notes                                                                                                  |
| ------ | ------------------- | ----- | ------ | ------------------------------------------------------------------------------------------------------ |
| CLI-01 | Local individual    | P1    | Pass   | CLI-0012 saved; list shows "QA-Nimal Tester". A digit in the name is refused                           |
| CLI-02 | Local company       | P2    | Pass   | "Enter the company name"; CLI-0013 saved and listed by company name                                    |
| CLI-03 | Local needs address | P2    | Pass   | Province, district and city each asked for                                                             |
| CLI-04 | Foreign individual  | P2    | Pass   | Differs: Sri Lanka is not offered; no country: "Choose the country"; passport messages as in the guide |
| CLI-05 | Delete              | P1    | Pass   | Client without sites deleted; client with sites refused                                                |

### Sites

| Case    | Test                           | Level | Result  | Notes                                                                                           |
| ------- | ------------------------------ | ----- | ------- | ----------------------------------------------------------------------------------------------- |
| SITE-01 | Create site                    | P1    | Pass    | SITE-0013, Not started                                                                          |
| SITE-02 | Contract value                 | P1    | Pass    | "Enter the contract value"                                                                      |
| SITE-03 | Dates                          | P2    | Pass    | All three date messages shown                                                                   |
| SITE-04 | Complete with workers          | P1    | Pass    | "2 worker assignment(s) are still open on this site..." (first asks start and completion dates) |
| SITE-05 | Complete with machines         | P1    | Pass    | "1 machine(s) are still on this site..." (site B; on site A the worker message shows first)     |
| SITE-06 | Change client after payment    | P1    | Pass    | "This site already has client payments, so its client cannot change."                           |
| SITE-07 | To labour-only with deliveries | P1    | Pass    | Change to "Labour only" refused because deliveries exist (N3 fixed)                             |
| SITE-08 | Delete                         | P1    | Pass    | Empty site deleted; used site refused                                                           |
| SITE-09 | Photos                         | P2    | Blocked | Waiting: a person must choose the file in the built-in browser; not run yet                     |

### Payment plan

| Case    | Test                           | Level | Result | Notes                                                                                                            |
| ------- | ------------------------------ | ----- | ------ | ---------------------------------------------------------------------------------------------------------------- |
| PLAN-01 | Percent stages must total 100% | P1    | Pass   | "The stages add up to 90%. They must add up to 100%."                                                            |
| PLAN-02 | Percent plan                   | P1    | Pass   | 300,000 / 300,000 / 400,000                                                                                      |
| PLAN-03 | Fixed amounts                  | P1    | Pass   | "The stages add up to Rs 900,000.00, but the contract value is Rs 1,000,000.00."                                 |
| PLAN-04 | Rounding                       | P1    | Pass   | 333,300.00 + 333,300.00 + 333,400.01 = 1,000,000.01                                                              |
| PLAN-05 | Paid stage protected           | P1    | Pass   | Cut to 5%: "would be less than what has already been paid"; remove: "already has payments ... cannot be removed" |
| PLAN-06 | Contract cut below paid        | P1    | Pass   | Site B: exact guide message. Site A (percent plan): refused with the stage message first                         |

### Extra work

| Case   | Test                   | Level | Result | Notes                                      |
| ------ | ---------------------- | ----- | ------ | ------------------------------------------ |
| VAR-01 | Add extra work         | P1    | Pass   | Total due rose to Rs 1,050,000.00          |
| VAR-02 | Remove paid extra work | P1    | Pass   | Once paid, extra work has no Remove button |

### Client payments

| Case    | Test                    | Level | Result  | Notes                                                                                                                                                             |
| ------- | ----------------------- | ----- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CPAY-01 | Record cash payment     | P1    | Pass    | SITE-0013: Rs 300,000.00 cash against stage 1 (Advance): receipt RCPT-00023; Received Rs 300,000.00, Outstanding Rs 700,000.00; stage shows Paid, balance Rs 0.00 |
| CPAY-02 | More than stage balance | P1    | Pass    | "\"Advance\" only has Rs 300,000.00 left to pay."                                                                                                                 |
| CPAY-03 | More than outstanding   | P1    | Pass    | "This is more than the client owes. Outstanding: Rs 1,000,000.00."                                                                                                |
| CPAY-04 | Fully paid site         | P1    | Pass    | "Nothing is outstanding on this site…"                                                                                                                            |
| CPAY-05 | Cheque details          | P2    | Pass    | "Enter the cheque number", "Enter the bank", "Enter the cheque date"                                                                                              |
| CPAY-06 | Future date             | P2    | Pass    | "Cannot be in the future"                                                                                                                                         |
| CPAY-07 | Payment slip            | P2    | Blocked | Waiting: a person must choose the file in the built-in browser; not run yet                                                                                       |
| CPAY-08 | Void payment            | P1    | Pass    | RCPT-00021 Voided, crossed out, who/when/reason shown; received 300,000 -> 100,000                                                                                |
| CPAY-09 | Void twice              | P2    | Pass    | Two tabs: RCPT-00020 voided once; second: "This payment is already voided."                                                                                       |
| CPAY-10 | Two people at once      | P1    | Pass    | Of two Rs 100,000 payments, one saved and one refused                                                                                                             |

### Machines

| Case   | Test                          | Level | Result | Notes                                                                                                                 |
| ------ | ----------------------------- | ----- | ------ | --------------------------------------------------------------------------------------------------------------------- |
| MCH-01 | Create machine                | P1    | Pass   | MCH-0013, Working, Main store, 100 h                                                                                  |
| MCH-02 | Start on a site               | P2    | Pass   | "Choose the site"; "Cannot be in the future"                                                                          |
| MCH-03 | Registration number           | P2    | Pass   | "!!" refused with the CAB-1234 message; "cab - 9876" saved as CAB9876 (MCH-0014)                                      |
| MCH-04 | Duplicate registration/serial | P2    | Partly | Duplicate registration and serial refused, naming the machine; the same serial in other letter case was accepted (N8) |
| MCH-05 | Purchase and warranty dates   | P3    | Pass   | "Cannot be in the future"; "Cannot be before the purchase date"                                                       |
| MCH-06 | Meter without unit            | P3    | Pass   | N11 fixed and re-tested: "Choose hours or km first" shows; clearing the reading lets the machine be saved             |
| MCH-07 | List filters                  | P2    | Pass   | Status, category and site filters return the right machines                                                           |

### Machine moves

| Case   | Test                | Level | Result | Notes                                                                         |
| ------ | ------------------- | ----- | ------ | ----------------------------------------------------------------------------- |
| MOV-01 | Move to site        | P1    | Pass   | Location SITE-0013; movement listed                                           |
| MOV-02 | Move to same place  | P3    | Pass   | Differs: The current site is not offered                                      |
| MOV-03 | Move back in time   | P2    | Pass   | Refused: "Cannot be before its last move (27/11/2026)." (N1 fixed, re-tested) |
| MOV-04 | Moved by            | P3    | Pass   | Differs: A Left employee is not offered as "Moved by"                         |
| MOV-05 | Move to closed site | P2    | Pass   | Differs: Completed and Cancelled sites are not offered                        |

### Maintenance

| Case   | Test                    | Level | Result | Notes                                                                                                                                                                                     |
| ------ | ----------------------- | ----- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MNT-01 | Add repair              | P1    | Pass   | Repair 5,000, meter 120: site suggested, saved, "Charged to" shows SITE-0013                                                                                                              |
| MNT-02 | Meter goes back         | P2    | Pass   | "The meter cannot go back. The last reading was 120.0."                                                                                                                                   |
| MNT-03 | Next service            | P3    | Partly | Both messages shown when a meter reading is entered; with the meter box empty, a next reading of 100 h under the last reading of 120 h was saved (N10); cleared by a second service entry |
| MNT-04 | No meter machine        | P3    | Pass   | Differs: No meter fields on a machine without a meter                                                                                                                                     |
| MNT-05 | No site charged         | P1    | Pass   | MCH-0016 in the Store: "Charge cost to site" empty; repair of Rs 500.00 saved, "Charged to" shows a dash, repair totals of all 14 sites unchanged                                         |
| MNT-06 | Which sites are offered | P2    | Pass   | MCH-0004 (on SITE-0004 from 07/10, SITE-0007 from 11/11): dated today both are offered; 01/11/2026 only SITE-0004; 01/10/2026 none ("No options"). Nothing saved                          |

### Machine status

| Case   | Test           | Level | Result | Notes                                                                                                                                                                                                                                                                                         |
| ------ | -------------- | ----- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| STS-01 | Status menu    | P1    | Pass   | Menu: Working → Under repair, Broken, Missing, Disposed; Under repair → Working, Broken, Missing, Disposed; Broken → Working, Under repair, Missing, Disposed; Missing → Found Working, Found Broken, Lost; Lost and Disposed have no Change status button. Test machine MCH-0015 is now Lost |
| STS-02 | Reason needed  | P2    | Pass   | "Give a reason" for Broken and Missing                                                                                                                                                                                                                                                        |
| STS-03 | Missing        | P2    | Pass   | "Where and when was it last seen?"                                                                                                                                                                                                                                                            |
| STS-04 | Found again    | P2    | Pass   | Found at a site without a site: "Choose the site"                                                                                                                                                                                                                                             |
| STS-05 | Final statuses | P1    | Pass   | Disposed machine: Move, Maintenance and Change status removed                                                                                                                                                                                                                                 |
| STS-06 | Future date    | P3    | Pass   | "Cannot be in the future"                                                                                                                                                                                                                                                                     |

### Assignments

| Case   | Test                        | Level | Result | Notes                                                                                    |
| ------ | --------------------------- | ----- | ------ | ---------------------------------------------------------------------------------------- |
| ASG-01 | Assign workers              | P1    | Pass   | Both on site and on the Sites tab (assigned from today, then start moved to 02/11)       |
| ASG-02 | Inactive employee           | P2    | Pass   | Differs: Inactive and Left workers are not offered, so the message cannot appear         |
| ASG-03 | Before joining              | P2    | Pass   | "EMP-0034 QA-Salary Worker joined on 27/11/2026; the assignment cannot start earlier."   |
| ASG-04 | Overlap                     | P1    | Pass   | "… is already on SITE-0010 · QA-Pone Site A …"                                           |
| ASG-05 | Same moment                 | P1    | Pass   | Of two assignments, one saved and one refused                                            |
| ASG-06 | Move start past marked days | P1    | Pass   | "Attendance is already marked on 09/11/2026; the assignment must start on or before it." |
| ASG-07 | End before marked days      | P1    | Pass   | "...marked on 11/11/2026; the assignment must end on or after it."                       |
| ASG-08 | Remove with attendance      | P1    | Pass   | Differs: Remove is not offered once days are marked                                      |
| ASG-09 | Closed sites                | P2    | Pass   | Cancelled site: no "Assign workers" button                                               |

### Attendance

| Case   | Test              | Level | Result | Notes                                                                                                                                                                                                                                    |
| ------ | ----------------- | ----- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ATT-01 | Normal day        | P1    | Pass   | 8h, no OT                                                                                                                                                                                                                                |
| ATT-02 | Overtime          | P1    | Pass   | 9h 30m, OT 1h 30m                                                                                                                                                                                                                        |
| ATT-03 | Half day          | P1    | Pass   | Defaults 08:00-12:00; out 20:00 still no OT; 0.5 paid day                                                                                                                                                                                |
| ATT-04 | Absent / Leave    | P1    | Pass   | Absent and Leave: no times, no paid day                                                                                                                                                                                                  |
| ATT-05 | Time checks       | P2    | Pass   | Differs: "Must be after check-in" and "Break is longer than the time on site" show on the row. The other two messages cannot appear: the time box holds only a full time, and a break of 300 is changed to 240 in the box. Nothing saved |
| ATT-06 | Missing times     | P2    | Pass   | "Enter the check-in time"; past day: "Enter the check-out time"; today saved with check-in only                                                                                                                                          |
| ATT-07 | Future date       | P1    | Pass   | "Attendance cannot be marked for a future date."                                                                                                                                                                                         |
| ATT-08 | Not assigned      | P1    | Pass   | Differs: Day before the assignment lists nobody ("Nobody is assigned...")                                                                                                                                                                |
| ATT-09 | Not employed      | P1    | Pass   | "Not employed on this date (before joining or after leaving)." Reached by saving Active + left date; a Left worker is normally not listed                                                                                                |
| ATT-10 | Two sites one day | P1    | Pass   | On screen with one scripted mark at SITE-0013: saving SITE-0010 shows "Already marked at another site on this date.", nothing saved                                                                                                      |
| ATT-11 | Paid day locked   | P1    | Pass   | Locked, "Paid in PR-0019"; tooltip says cancel the pay run (wording differs)                                                                                                                                                             |
| ATT-12 | Month grid        | P2    | Pass   | Month grid showed day 27 and 3.5 paid days right after saving                                                                                                                                                                            |
| ATT-13 | Today status      | P3    | Pass   | Worked today, Working, Not checked in; the Workers tab showed old values after saving until the page was reloaded (N12)                                                                                                                  |
| ATT-14 | Dashboard counts  | P2    | Pass   | Dashboard 24 assigned, 1 present, 1 marked = attendance pages                                                                                                                                                                            |

### Advances

| Case   | Test                   | Level | Result | Notes                                                                                                                       |
| ------ | ---------------------- | ----- | ------ | --------------------------------------------------------------------------------------------------------------------------- |
| ADV-01 | Give advance           | P1    | Pass   | ADV-00006 saved                                                                                                             |
| ADV-02 | Advance rules          | P1    | Pass   | Differs: "Cannot be before they joined (01/11/2026)"; former staff are not listed, so the active-only message cannot appear |
| ADV-03 | Void recovered advance | P1    | Pass   | "A pay run has already taken this advance back. Cancel that pay run first, then void the advance."                          |

### Pay runs

| Case   | Test                      | Level | Result | Notes                                                                                                                            |
| ------ | ------------------------- | ----- | ------ | -------------------------------------------------------------------------------------------------------------------------------- |
| PAY-01 | Suggested start           | P2    | Pass   | New pay run suggests From 27/11/2026, the day after the latest active run (PR-0018 ends 26/11/2026); To is today. No run created |
| PAY-02 | Range limit               | P1    | Pass   | "A pay run can cover at most 62 days"                                                                                            |
| PAY-03 | Create pay run            | P1    | Pass   | Amounts matched the worked sums (advance 10,000)                                                                                 |
| PAY-04 | Split by site             | P1    | Pass   | Rs 5,000.00 + Rs 2,500.00 = gross Rs 7,500.00                                                                                    |
| PAY-05 | Monthly employee          | P1    | Pass   | Rs 60,000 monthly, 10 days: Rs 20,000.00                                                                                         |
| PAY-06 | Fixed OT rate             | P1    | Pass   | 2 h × Rs 500 = Rs 1,000.00                                                                                                       |
| PAY-07 | Advance bigger than gross | P1    | Pass   | Advance 10,000, gross 8,062.50: net 0.00, 1,937.50 carried over                                                                  |
| PAY-08 | Nothing to pay            | P1    | Pass   | "Someone you chose has no paid attendance in these dates…"                                                                       |
| PAY-09 | Paid twice                | P1    | Pass   | New run over 11-12/11: "Already in PR-0019", cannot be ticked                                                                    |
| PAY-10 | Same moment               | P1    | Pass   | Of two identical pay runs, one created (PR-0018) and one refused                                                                 |
| PAY-11 | Attendance locked         | P1    | Pass   | Same lock                                                                                                                        |
| PAY-12 | Cancel with payments      | P1    | Pass   | "This pay run has 1 payment. Void it first, then cancel."                                                                        |
| PAY-13 | Cancel run                | P1    | Pass   | PR-0019 Cancelled with who/when/reason; attendance unlocked; advance open again                                                  |
| PAY-14 | Wages owed                | P1    | Pass   | Wages owed 74,015.63 + 27,500.00 = 101,515.63 on Dashboard and Wages                                                             |
| PAY-15 | Employee pay tab          | P2    | Pass   | Pay tab matches PR-0020, payments (one voided) and advance; a cancelled run is not in the runs table                             |

### Wage payments

| Case    | Test              | Level | Result | Notes                                                                                                                                                                                                                                          |
| ------- | ----------------- | ----- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WPAY-01 | Pay part          | P1    | Pass   | Rs 3,000 paid; line Partly paid with the right balance                                                                                                                                                                                         |
| WPAY-02 | Overpay           | P1    | Pass   | "This is more than is owed. Balance: Rs 3,062.50."                                                                                                                                                                                             |
| WPAY-03 | Pay the rest      | P1    | Pass   | PR-0020, QA-Daily: the line's Pay button paid the rest (PAY-00185, Rs 5,062.50), line shows Paid, balance Rs 0.00. Paying again from a second tab opened earlier: "This person is already fully paid in this pay run."; no extra payment saved |
| WPAY-04 | Pay all remaining | P1    | Pass   | All paid; a second try: "Everyone in this pay run is already paid."                                                                                                                                                                            |
| WPAY-05 | Void payment      | P1    | Pass   | PAY-00183 Voided, struck through; balance back to 6,062.50                                                                                                                                                                                     |

### Suppliers

| Case   | Test               | Level | Result | Notes                                                                                                                                                           |
| ------ | ------------------ | ----- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SUP-01 | Create supplier    | P1    | Pass   | SUP-0009, Active                                                                                                                                                |
| SUP-02 | Duplicate          | P2    | Pass   | "A supplier with this name in this city already exists (SUP-0009)" (different letter case)                                                                      |
| SUP-03 | Drivers            | P2    | Pass   | Differs: Added and edited; a driver on a delivery has no Delete (Edit and Archive only), so the message cannot appear; archived one not offered; unused deleted |
| SUP-04 | Inactive supplier  | P2    | Pass   | Differs: Inactive supplier has no Record delivery button and is not offered in the delivery form, so the message cannot appear; set back to Active              |
| SUP-05 | Delete             | P1    | Pass   | "This supplier has deliveries or payments. Mark them Inactive instead."                                                                                         |
| SUP-06 | Supplier balance   | P1    | Pass   | Billed 66,000, paid 10,000, owe 56,000 = bills and payments                                                                                                     |
| SUP-07 | Site materials tab | P2    | Pass   | Materials 63,000, transport 3,000, owed 56,000; Sand 3 cube; voided bill listed with no balance                                                                 |

### Deliveries

| Case   | Test                       | Level | Result | Notes                                                                                                                                                                                   |
| ------ | -------------------------- | ----- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DEL-01 | Record delivery            | P1    | Pass   | DEL-00052: QA-Supplier Hardware, SITE-0011, 10 × Cement 50 kg at Rs 2,500, transport Rs 3,000, bill QA-PARTLY-01: materials Rs 25,000.00 + transport Rs 3,000.00 = Rs 28,000.00, Unpaid |
| DEL-02 | Labour-only site           | P1    | Pass   | Differs: Labour-only site is not offered in the delivery site list, so the message cannot appear                                                                                        |
| DEL-03 | Cancelled site             | P2    | Pass   | Differs: A Cancelled site is not offered in the delivery site list, so the message cannot appear                                                                                        |
| DEL-04 | Bill number reused         | P1    | Pass   | "This bill number is already recorded (DEL-00047)"                                                                                                                                      |
| DEL-05 | Zero bill                  | P1    | Pass   | "The bill total must be more than 0"                                                                                                                                                    |
| DEL-06 | Decimal quantities         | P1    | Pass   | "Sand 2.5 cube", line Rs 45,000.00                                                                                                                                                      |
| DEL-07 | Wrong driver               | P3    | Pass   | Differs: Only the chosen supplier's drivers are offered; changing the supplier clears the driver                                                                                        |
| DEL-08 | Paid now                   | P1    | Pass   | "Enter the amount paid"; "More than the bill (Rs 28,000.00)"; 10,000 cash -> Partly paid                                                                                                |
| DEL-09 | Archived material          | P2    | Pass   | Archived material not offered; DEL-00051 still shows it                                                                                                                                 |
| DEL-10 | Void delivery with payment | P1    | Pass   | "Payments are linked to this bill. Void them first."                                                                                                                                    |
| DEL-11 | Void delivery              | P1    | Pass   | DEL-00049 Voided; site materials 80,000 -> 35,000; supplier billed 83,000 -> 38,000                                                                                                     |

### Supplier payments

| Case    | Test                  | Level | Result | Notes                                                                                  |
| ------- | --------------------- | ----- | ------ | -------------------------------------------------------------------------------------- |
| SPAY-01 | Oldest bill first     | P1    | Pass   | Split suggested 28,000 + 2,000; payment saved as SPAY-00020 (with the changed split)   |
| SPAY-02 | Change the split      | P1    | Pass   | 27,000 + 3,000 saved; Paid 30,000, We owe 8,000                                        |
| SPAY-03 | More than a bill      | P1    | Pass   | "More than this bill's balance (Rs 28,000.00)" under the right bill                    |
| SPAY-04 | Bill closed meanwhile | P1    | Pass   | Second payment refused; N4 fixed and re-tested: the message is under the bill typed in |
| SPAY-05 | Void payment          | P1    | Pass   | SPAY-00020 Voided; both bills Unpaid at 28,000 and 10,000 again                        |

### Site costs

| Case    | Test                           | Level | Result | Notes                                                                                                                                                                                                                                                       |
| ------- | ------------------------------ | ----- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| COST-01 | Estimated labour               | P1    | Pass   | Estimate Rs 10,625.00 = hand sum                                                                                                                                                                                                                            |
| COST-02 | Estimate becomes pay run       | P1    | Pass   | Rs 36,062.50 moved from estimate to pay-run labour; total unchanged                                                                                                                                                                                         |
| COST-03 | Materials and transport        | P1    | Pass   | Materials 35,000 (25,000 + 10,000), transport 3,000                                                                                                                                                                                                         |
| COST-04 | Voided delivery                | P1    | Pass   | Voided delivery no longer counted                                                                                                                                                                                                                           |
| COST-05 | Repairs follow the chosen site | P1    | Pass   | MCH-0013: repair Rs 1,000.00 suggested and charged to SITE-0013; machine moved to the store the same day; repair Rs 700.00 with the site left empty. SITE-0013 "Machine repairs" Rs 11,000.00 (10,000 + 1,000), other sites unchanged, the 700 shows a dash |
| COST-06 | Budget near                    | P1    | Pass   | Budget 90,694.44: "Near budget", 90%                                                                                                                                                                                                                        |
| COST-07 | Budget over                    | P1    | Pass   | Budget 80,000: "Over budget" 102%; Dashboard 2 near 1 over -> 1 near 2 over                                                                                                                                                                                 |
| COST-08 | No budget                      | P2    | Pass   | Budget cleared: "No budget set", no level                                                                                                                                                                                                                   |
| COST-09 | Profit and cash                | P1    | Pass   | Differs: Total 81,625, profit 918,375, cash 82,000 = hand sums. Paid out includes the 2,000 advance taken back (by design; the guide does not say so)                                                                                                       |
| COST-10 | Sites list columns             | P2    | Pass   | Columns match site cards; filters Over (0013, 0005), Near (0004), No budget (0014) correct                                                                                                                                                                  |

### Site report

| Case   | Test        | Level | Result | Notes                                                                                                                                                                                                                          |
| ------ | ----------- | ----- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| RPT-01 | Site report | P1    | Pass   | One file with Summary, Labour (runs and estimate), Materials, Client payments and Repairs sheets; all 11 summary amounts equal the cost card, and each sheet adds up to them. Contents read from the file, not opened in Excel |

### Dashboard

| Case   | Test                | Level | Result | Notes                                                                                                   |
| ------ | ------------------- | ----- | ------ | ------------------------------------------------------------------------------------------------------- |
| DSH-01 | Site counts         | P2    | Pass   | Dashboard 6 active, 4 not started, 1 on hold = Sites list                                               |
| DSH-02 | Workers today       | P2    | Pass   | Same figures                                                                                            |
| DSH-03 | Client outstanding  | P1    | Pass   | Sum of 13 sites' outstanding 35,486,700.01 = Dashboard                                                  |
| DSH-04 | Overdue stages      | P1    | Pass   | Overdue stage listed, and gone after payment                                                            |
| DSH-05 | Owed to suppliers   | P1    | Pass   | Sum of 9 suppliers' balances 1,509,210.00, 8 owed = Dashboard                                           |
| DSH-06 | Wages owed and late | P1    | Pass   | Dashboard 79,640.63, 8 people, 8 late = Who is owed                                                     |
| DSH-07 | Budget alerts       | P2    | Pass   | 1 near, 2 over = Sites list percentages                                                                 |
| DSH-08 | Running sites       | P2    | Pass   | 11 open sites; received %, budget % and profit match the Sites list (a value above 100% cannot be made) |

### Admin lists

| Case   | Test                 | Level | Result | Notes                                                                                                                                           |
| ------ | -------------------- | ----- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| LKP-01 | Add value            | P2    | Pass   | QA2-Value Active in all six lists and offered in each form (employee type, work type, contract type, machine category, supplier type, material) |
| LKP-02 | Duplicate name       | P2    | Pass   | "This name already exists" on all six admin lists; no rows added                                                                                |
| LKP-03 | Required choice      | P2    | Pass   | Differs: Material without unit: "Choose the unit". Contract type uses a switch (off by default), so no unchosen state                           |
| LKP-04 | Archive              | P2    | Pass   | Same: archived value stays on the old record, not offered for new                                                                               |
| LKP-05 | Delete in use        | P1    | Pass   | Differs: Delete is offered only for unused values (Sand, used by 2: Edit and Archive only; Transport, unused: Delete)                           |
| LKP-06 | Delete unused        | P3    | Pass   | "ZZTEST Unused" supplier type deleted after confirm                                                                                             |
| LKP-07 | Contract type effect | P1    | Pass   | Differs: Same: contract type without materials blocks deliveries                                                                                |

### Files

| Case    | Test          | Level | Result  | Notes                                                                                     |
| ------- | ------------- | ----- | ------- | ----------------------------------------------------------------------------------------- |
| FILE-01 | Allowed file  | P2    | Blocked | Waiting: a person must choose the file in the built-in browser; not run yet               |
| FILE-02 | Too large     | P2    | Blocked | Waiting: a person must choose the file in the built-in browser; not run yet               |
| FILE-03 | Wrong type    | P2    | Blocked | Waiting: a person must choose the file in the built-in browser; not run yet               |
| FILE-04 | Fake file     | P1    | Pass    | A text file named .jpg was refused (through the upload address, not the file picker)      |
| FILE-05 | Many photos   | P3    | Blocked | Waiting: a person must choose the file in the built-in browser; not run yet               |
| FILE-06 | Private files | P1    | Pass    | File link without sign-in: Unauthorized (through the upload address, not the file picker) |
| FILE-07 | Replace       | P3    | Blocked | Waiting: a person must choose the file in the built-in browser; not run yet               |

### Security

| Case   | Test                              | Level | Result | Notes                                                                                                                                                                                                                                                    |
| ------ | --------------------------------- | ----- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SEC-01 | Sign-in flood                     | P1    | Pass   | 11th attempt: "Too many sign-in attempts from this device…"; RATE_LIMITED recorded                                                                                                                                                                       |
| SEC-02 | Role by URL                       | P1    | Pass   | 31 page addresses checked: all "No access", no records or amounts in the response                                                                                                                                                                        |
| SEC-03 | Script in text                    | P1    | Partly | Script and image-tag text in a machine's name, brand, notes, condition and repair (description, shop) shows as plain text on the detail page, maintenance table, history, machine list and security log; no pop-up. Excel not checked (needs a download) |
| SEC-04 | SQL-like input                    | P1    | Pass   | 16 list searches with ' OR 1=1 -- and %: no match or literal match, no error                                                                                                                                                                             |
| SEC-05 | Cookies                           | P1    | Partly | nc_at, nc_rt HttpOnly; nc_rt only /api/auth; nc_csrf readable. Secure flag is set only in production, not testable here                                                                                                                                  |
| SEC-06 | Other website                     | P1    | Pass   | Request from another website refused (403); "CSRF rejected" in the Security log (request sent from the command line)                                                                                                                                     |
| SEC-07 | Page in a frame                   | P2    | Pass   | A page on another origin: the frame stays empty, blocked by frame-ancestors 'none' (X-Frame-Options: DENY)                                                                                                                                               |
| SEC-08 | Error details                     | P1    | Partly | Bad requests give plain messages with no technical detail. A real server error page needs a production build                                                                                                                                             |
| SEC-09 | Old session after password change | P1    | Pass   | Changing the password signed out the other session (other device signed in outside the browser)                                                                                                                                                          |
| SEC-10 | Back button after sign-out        | P1    | Pass   | Pressing Back several times shows no private data                                                                                                                                                                                                        |

### Performance

| Case    | Test                       | Level | Result  | Notes                                                                                                                                           |
| ------- | -------------------------- | ----- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| PERF-01 | Dashboard first load       | P2    | Partly  | Development server only: dashboard loaded in 0.3-0.8 s, first paint 2.5-2.7 s (target 3 s). Not measured on a production build or live data     |
| PERF-02 | Any list with filters      | P2    | Partly  | Development server only: search on Sites 1.4 s, Employees 0.6 s, Deliveries 0.6 s (target 2 s). Not measured on a production build or live data |
| PERF-03 | Saving a form              | P2    | Partly  | Development server only: "Supplier saved" 0.3 s, "Client saved" 0.2 s (target 2 s). Not measured on a production build or live data             |
| PERF-04 | Excel export of 5,000 rows | P3    | Blocked | Needs a file download and 5,000 rows                                                                                                            |
| PERF-05 | Site report                | P3    | Partly  | Development server only: the file was saved 0.3 s after the click (target 10 s), with a small amount of data                                    |

## 9. Notes for the QA team

| Topic                           | Note                                                                                                                                                                                                                                                      |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Changed after testing           | Sign-in, users, supplier payments, the machine form and page forms changed after their cases were run (N4, N5, N6, N11, N13, R-1, R-2). The changed parts were re-checked, not every case: run AUTH, USR, SPAY and Maintenance cases again before release |
| Fixes not committed             | The fixes are in the working copy and wait to be committed; see cicd/RELEASE-QUEUE.md                                                                                                                                                                     |
| Guide AUTH-05                   | The lock message appears on the 5th wrong try                                                                                                                                                                                                             |
| Guide VAR-02                    | Expect no Remove button, not a message                                                                                                                                                                                                                    |
| Guide PAY-08                    | Change attendance while the pay preview is open                                                                                                                                                                                                           |
| Guide ATT-10, USR-06            | Cannot happen through normal use: ATT-10 needs a prepared record; USR-06 needs two requests at once                                                                                                                                                       |
| "Two people at once"            | Tested with two windows, one submit right after the other                                                                                                                                                                                                 |
| Guide: wrong choice not offered | ADV-02, ASG-02, ASG-08, ATT-08, DEL-02, DEL-03, DEL-07, EMP-05, LKP-05, LKP-07, MNT-04, MOV-02, MOV-04, MOV-05, SUP-03, SUP-04: expect no option, not a message                                                                                           |
| Guide: message wording          | LKP-03, CLI-04: update the expected text to what the app shows                                                                                                                                                                                            |
| Speed (PERF-01 to 03)           | Within target on the development server with little data; measure again on a production build                                                                                                                                                             |
| Guide: cash position            | Paid out also counts advances taken back in a pay run                                                                                                                                                                                                     |
| Test records                    | QA-, QA2- and ZZTEST records are still in the development database                                                                                                                                                                                        |
