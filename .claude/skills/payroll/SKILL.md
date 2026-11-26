---
name: payroll
description: Wages in the Next Construction app — pay runs over a date range, pay maths per employment type, overtime, advances and their recovery, wage payments, voids and cancels, wages owed. This is money, so every change is size L with tests first and a GO review. Use for anything under /payroll or the pay tab of an employee or site.
---

# Payroll (money: always size L)

Decisions 2026-11-25; rules verified in code 2026-11-26.

## Where

| What      | Where                                                                                                      |
| --------- | ---------------------------------------------------------------------------------------------------------- |
| Pay maths | `src/lib/payroll.ts` (+ test): `dayRate`, `otRate`, `workPay`, `lineTotals`, `linePayStatus`, `periodDays` |
| Schema    | `src/lib/validation/payroll.ts` (**no test yet**)                                                          |
| Service   | `src/server/services/payroll.service.ts`                                                                   |
| Screens   | `src/app/(app)/payroll/`                                                                                   |
| UI        | `src/components/payroll/` (`PayDialogs`, `PaymentsCard`, `EmployeePay`, `SiteLabour`, `WagesOwed`)         |
| Entities  | `pay-run`, `pay-run-line`, `pay-run-line-site`, `wage-payment`, `employee-advance`                         |
| Migration | `AddPayroll`                                                                                               |

## Pay maths

- Daily wage and contract: `payRate` × paid days.
- Monthly: `payRate` / 30 (`MONTH_DAYS`) × paid days ("pay per day", decided 2026-11-25).
- Paid days = sum of attendance `dayFraction` (half day = 0.5).
- OT rate = the employee's fixed `otHourlyRate` if set, else day rate / 8 × 1.5
  (`HOURS_PER_DAY`, `OT_MULTIPLIER`). OT pay = OT minutes / 60 × OT rate.
- Each line is split per site (`pay_run_line_sites`) so site labour cost is exact.
- **No EPF/ETF** (decided "Not now").

## Pay runs

- Any date range up to **62 days** (`MAX_PAY_RUN_DAYS`). Number `PR-0001`.
- **No overlap per employee**: a DB exclusion constraint over active lines, plus the friendly
  check (`alreadyIn`) and `overlapRace` if two users clash. Employees are locked in id order.
- Everyone chosen must have paid attendance in the range (`nothingToPay`).
- While active, the attendance it covers is locked (see `workforce`).
- Cancel only when it has **no recorded payments** (void them first).

## Advances

- Only to ACTIVE employees, not before their join date. Number `ADV-00001`.
- Taken back **in full** by the next pay run, **capped at gross pay** (the rest stays owed).
- An advance already taken back by a pay run can't be voided (cancel that pay run first).

## Wage payments

- Per line, never more than the line's balance (`moreThanOwed`); line status `UNPAID`,
  `PARTLY_PAID`, `PAID`. Number `PAY-...`. "Pay all remaining" for a whole run.
- Void, never delete. Voiding brings the balance back.
- Wages owed (dashboard and Payroll page) = net pay − payments on active lines; late after 7 days.

## Must stay true (test these)

- net = gross − advance taken; advance taken ≤ gross; payments ≤ net.
- Sum of line-site amounts = line gross.
- Cancel or void leaves owed amounts and the labour estimate correct.
- All amounts are decimal strings; no floats.

## Open work

- EPF/ETF (backlog, L).
- Tests for `src/lib/validation/payroll.ts`.
