# Next Construction — P1 Test Results

**Date:** 27/11/2026 · **App:** http://localhost:3000 (development mode) · **Browser:** built-in browser, desktop width

## Summary

| Result                      | Cases              |
| --------------------------- | ------------------ |
| Pass                        | 45                 |
| Partly passed               | 2 (EMP-06, SEC-08) |
| Blocked                     | 1 (EMP-11)         |
| Cannot be tested as written | 2 (ATT-10, USR-06) |
| **Total**                   | **50**             |

**Release rule (no open P1 defect):** one P1 security defect (N5) was found during the run. It was **fixed and re-tested on 27/11/2026**, so no P1 defect is open.

## Defects

### N5 — P1 — Sign-in password can appear in the web address (FIXED)

- **Steps:** open the sign-in page while its script has not loaded yet (very slow connection, or http://127.0.0.1:3000/login on the development server), type a username and password, press **Sign in**.
- **Expected:** the details are sent privately, or nothing happens.
- **Actual:** the browser loads `/login?identifier=…&password=…`. The password then sits in the address bar and browser history, and a web server in front of the app would normally log it.
- **Cause:** the form has no `method="post"` (`src/app/(auth)/login/LoginForm.tsx:37`). The change-password form is written the same way (`ChangePasswordForm.tsx:46`); it was not reproduced.

- **Fix (27/11/2026):** both forms send by POST, and the button stays disabled until the page is ready. Re-tested: before the script loads, Enter and clicking do nothing and the address stays clean; normal sign-in and password change work.
- **Other forms (27/11/2026):** the employee, client, site, machine and supplier forms got the same fix and were re-tested.

### N4 — P2 — Supplier payment error shows on the wrong bill

In SPAY-04 the second payment for DEL-00046 was correctly refused, but "This bill is no longer open" appeared under the amount for **DEL-00045**.

- **Fix (27/11/2026):** the message now stays under the bill that was typed in, and so does "More than this bill's balance". Re-tested on screen.

### Small defects (P3)

| ID  | Where   | Problem                                                                                  |
| --- | ------- | ---------------------------------------------------------------------------------------- |
| N1  | EMP-15  | The message shows the date as 2026-11-16, not DD/MM/YYYY                                 |
| N2  | EMP-06  | An empty pay rate shows "Enter an amount like 2500 or 2500.50", not "Enter the pay rate" |
| N3  | SITE-07 | Message says "1 material deliveries are recorded"                                        |

## Results

| ID      | Result      | What happened                                                                                                                     |
| ------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------- |
| AUTH-03 | Pass        | "Incorrect username/email or password."                                                                                           |
| AUTH-05 | Pass        | 5th wrong try: "Too many failed attempts. Try again in 15 minutes."; the correct password is refused too; ACCOUNT_LOCKED recorded |
| AUTH-07 | Pass        | "This account is disabled. Please contact an administrator."                                                                      |
| AUTH-10 | Pass        | After sign-out, Back returns to sign-in                                                                                           |
| AUTH-12 | Pass        | The other session was signed out from My sessions                                                                                 |
| AUTH-13 | Pass        | Sign out everywhere signed out this browser and the other session                                                                 |
| AUTH-15 | Pass        | A Site Supervisor gets "No access" on every business page; menu shows Dashboard only                                              |
| SEC-01  | Pass        | 11th attempt: "Too many sign-in attempts from this device…"; RATE_LIMITED recorded                                                |
| SEC-02  | Pass        | 31 page addresses checked: all "No access", no records or amounts in the response                                                 |
| SEC-06  | Pass        | Request from another website refused (403); "CSRF rejected" in the Security log                                                   |
| SEC-08  | Partly      | Bad requests give plain messages with no technical detail. A real server error page needs a production build                      |
| SEC-09  | Pass        | Changing the password signed out the other session                                                                                |
| SEC-10  | Pass        | Pressing Back several times shows no private data                                                                                 |
| USR-01  | Pass        | A new user cannot leave the change-password page                                                                                  |
| USR-03  | Pass        | Reset signed the user out; a new password is required at next sign-in                                                             |
| USR-04  | Pass        | Role change signed the user out; new role at next sign-in                                                                         |
| USR-05  | Pass        | "You cannot change your own role."; no Disable option on your own account                                                         |
| USR-06  | Cannot test | The admin doing the change is always a second active admin, so "last admin" cannot happen on screen                               |
| EMP-06  | Partly      | Rate 0 correct; empty rate shows a different message (N2)                                                                         |
| EMP-11  | Blocked     | The test browser cannot choose files                                                                                              |
| EMP-14  | Pass        | "This employee is still assigned to a site. End the assignment first (Sites tab)."                                                |
| EMP-15  | Pass        | Refused: "Cannot be after their first site assignment (2026-11-16)." (N1)                                                         |
| EMP-17  | Pass        | New employee deleted; employee with attendance refused                                                                            |
| CLI-05  | Pass        | Client without sites deleted; client with sites refused                                                                           |
| SITE-06 | Pass        | "This site already has client payments, so its client cannot change."                                                             |
| SITE-07 | Pass        | Change to "Labour only" refused because deliveries exist (N3)                                                                     |
| SITE-08 | Pass        | Empty site deleted; used site refused                                                                                             |
| PLAN-03 | Pass        | "The stages add up to Rs 900,000.00, but the contract value is Rs 1,000,000.00."                                                  |
| PLAN-04 | Pass        | 333,300.00 + 333,300.00 + 333,400.01 = 1,000,000.01                                                                               |
| VAR-02  | Pass        | Once paid, extra work has no Remove button                                                                                        |
| CPAY-04 | Pass        | "Nothing is outstanding on this site…"                                                                                            |
| CPAY-10 | Pass        | Of two Rs 100,000 payments, one saved and one refused                                                                             |
| ASG-04  | Pass        | "… is already on SITE-0010 · QA-Pone Site A …"                                                                                    |
| ASG-05  | Pass        | Of two assignments, one saved and one refused                                                                                     |
| ATT-10  | Cannot test | A site only lists workers assigned to it that day                                                                                 |
| PAY-04  | Pass        | Rs 5,000.00 + Rs 2,500.00 = gross Rs 7,500.00                                                                                     |
| PAY-05  | Pass        | Rs 60,000 monthly, 10 days: Rs 20,000.00                                                                                          |
| PAY-06  | Pass        | 2 h × Rs 500 = Rs 1,000.00                                                                                                        |
| PAY-07  | Pass        | Advance 10,000, gross 8,062.50: net 0.00, 1,937.50 carried over                                                                   |
| PAY-08  | Pass        | "Someone you chose has no paid attendance in these dates…"                                                                        |
| PAY-10  | Pass        | Of two identical pay runs, one created (PR-0018) and one refused                                                                  |
| PAY-14  | Pass        | Wages owed 74,015.63 + 27,500.00 = 101,515.63 on Dashboard and Wages                                                              |
| WPAY-04 | Pass        | All paid; a second try: "Everyone in this pay run is already paid."                                                               |
| COST-02 | Pass        | Rs 36,062.50 moved from estimate to pay-run labour; total unchanged                                                               |
| DSH-04  | Pass        | Overdue stage listed, and gone after payment                                                                                      |
| SUP-05  | Pass        | "This supplier has deliveries or payments. Mark them Inactive instead."                                                           |
| SPAY-04 | Pass        | Second payment refused (message on the wrong bill, N4)                                                                            |
| STS-05  | Pass        | Disposed machine: Move, Maintenance and Change status removed                                                                     |
| FILE-04 | Pass        | A text file named .jpg was refused                                                                                                |
| FILE-06 | Pass        | File link without sign-in: Unauthorized                                                                                           |

## How some cases were tested

- **Test records** were created by a script; the test actions were done on screen unless noted here.
- **"Two people at once"** (CPAY-10, ASG-05, PAY-10, SPAY-04, WPAY-04): two browser windows submitted one right after the other, not at exactly the same instant.
- **The "other device"** in AUTH-12, AUTH-13, SEC-09, USR-03 and USR-04 was a second sign-in made outside the browser through the app's sign-in address.
- **SEC-06** was sent from the command line; the log entry was checked on screen.
- **FILE-04 and FILE-06** used the app's upload address, not the file picker.
- **AUTH-05 and SEC-01** log entries were checked in the database, not on screen.
- **PAY-08** was reached by changing attendance while the pay preview was open.

## Corrections for the QA guide

- AUTH-05: the lock message appears on the 5th wrong try.
- VAR-02: expect no Remove button, not a message.
- PAY-08: add the way to reach it (see above).
- ATT-10 and USR-06: remove or rewrite; they cannot happen on screen.

## Test data left in the development database

Client CLI-0011, sites SITE-0010 and SITE-0011, employees EMP-0025 to EMP-0029, machine MCH-0012, pay run PR-0018 with its payments, advance ADV-00006, delivery DEL-00046, supplier payment SPAY-00019, client receipts on the two sites, one assignment for EMP-0024 and one small test picture. All temporary user accounts were removed.

A backup from before this run is at `backups/dev-20261127-090044-before-p1-tests.dump`.

## Not covered

The other untested cases in the guide (P2 and P3), both end-to-end scenarios, the regression checklist, accessibility, performance and other browsers and phones.
