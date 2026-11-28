---
name: people
description: Employees and app users in the Next Construction app — employee records, NIC, types and skills, statuses, the user accounts, roles and passwords. Use when changing anything under /employees, /admin/users, /admin/employee-types or /account.
---

# People: employees and users

Rules verified in code on 2026-11-26.

## Employees

| What      | Where                                                             |
| --------- | ----------------------------------------------------------------- |
| Constants | `src/lib/employees.ts`                                            |
| Schema    | `src/lib/validation/employee.ts` (+ test)                         |
| Service   | `src/server/services/employee.service.ts`                         |
| Screens   | `src/app/(app)/employees/`, `src/app/(app)/admin/employee-types/` |
| Entities  | `employee`, `employee-phone`, `employee-type`                     |

Rules:

- Number `EMP-...` from a DB sequence (`EMPLOYEE_NO_PREFIX`).
- Status `ACTIVE`, `INACTIVE`, `LEFT`. Type `DAILY_WAGE`, `MONTHLY`, `CONTRACT`.
  Skill level `SKILLED`, `SEMI_SKILLED`, `UNSKILLED`. Gender `MALE`, `FEMALE`.
- At least **18 years old** (`MIN_EMPLOYEE_AGE`). Valid Sri Lankan NIC, old or new format
  (`src/lib/nic.ts`), and **unique** (`assertNicFree`).
- District must be in the chosen province (`src/lib/sri-lanka.ts`).
- `LEFT` needs a left date not before the join date; "do not rehire" needs a reason.
- Bank: both bank and account number (6–20 digits) or neither. Emergency contact: both name and
  phone or neither.
- Setting a status other than ACTIVE is refused while the employee has site assignments open
  after the left date (or today).
- The join date can't move after their first attendance.
- An archived employee type can stay on a record that has it, but can't be newly chosen.
- `payRate` is required (> 0); `otHourlyRate` is optional (see `payroll` for how it is used).
- Delete only when there is no history (`employeeHasHistory`); otherwise set the status.

## Users (sign-in accounts)

| What    | Where                                                                      |
| ------- | -------------------------------------------------------------------------- |
| Roles   | `src/lib/auth/roles.ts`                                                    |
| Schema  | `src/lib/validation/user.ts` (+ test)                                      |
| Service | `src/server/services/user.service.ts`                                      |
| Screens | `src/app/(app)/admin/users/`, `src/app/(app)/account/{password,sessions}/` |

Rules:

- Roles `ADMIN`, `MANAGER`, `ACCOUNTANT`, `SITE_SUPERVISOR`; only ADMIN has access today.
- There must always be **at least one active Admin**. You can't change your own role or
  disable your own account. Any change that could remove an Admin calls `lockActiveAdmins`
  first in its transaction, so two changes at once cannot both pass (2026-11-27).
- New users and admin password resets get `mustChangePassword`; they are sent to
  `/account/password` until they change it.
- Changing the role, disabling, or a password change bumps `tokenVersion`, which signs the user
  out everywhere.
- Password at least 10 characters (`PASSWORD_MIN` in `src/lib/validation/common.ts`), argon2.
- **User to employee link (2026-11-28)**: `users.employeeId` (nullable, FK employees, unique among
  live users, DB check `employeeId IS NULL OR role = 'SITE_SUPERVISOR'`). Only a Site Supervisor
  can be linked, to an active employee with no other account; set on the user form (the picker
  shows only when the role is Site Supervisor). It is what makes a supervisor "the supervisor" of
  the sites where `sites.supervisorId` is that employee (see `client-portal`). Changing the role
  away from Site Supervisor needs the link cleared. An employee with an account counts as history
  (cannot be deleted); marking them Left ends the supervisor's access to My sites.
- A Site Supervisor can use only My sites, plan and progress of their sites, and the account pages.
  Other roles (MANAGER, ACCOUNTANT) still reach no module.

## Open work

- Decide what MANAGER, ACCOUNTANT and SITE_SUPERVISOR can see and do (backlog, size L).
