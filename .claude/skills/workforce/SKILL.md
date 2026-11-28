---
name: workforce
description: Site assignments and daily attendance in the Next Construction app — assigning workers to sites, the day sheet and month grid, check-in/out, half days, overtime minutes, and the lock once a day is paid. Feeds payroll and site labour cost. Use for anything under /attendance or the workers and attendance tabs of a site or employee.
---

# Workforce: assignments and attendance

Rules verified in code on 2026-11-26.

## Where

| What      | Where                                                                                                  |
| --------- | ------------------------------------------------------------------------------------------------------ |
| Day maths | `src/lib/attendance.ts` (+ test): `computeDay`, `checkDay`, `todayStatus`                              |
| Schema    | `src/lib/validation/attendance.ts`                                                                     |
| Service   | `src/server/services/workforce.service.ts`                                                             |
| Screens   | `src/app/(app)/attendance/`, site and employee detail tabs                                             |
| UI        | `src/components/attendance/` (`AttendanceSheet`, `MonthlySheet`, `SiteAttendance`, `SiteWorkers`, ...) |
| Entities  | `site-assignment`, `attendance`                                                                        |

## Assignments

- An employee can't have two assignments that overlap in time (DB exclusion constraint plus a
  friendly check; `overlapRace` if two users clash).
- Only ACTIVE employees, not before their join date.
- An assignment's start can't move after, or its end before, days already marked.
- An assignment with attendance can't be deleted.

## Attendance

- Status `PRESENT`, `HALF_DAY`, `ABSENT`, `LEAVE`.
- Only on days the employee is assigned to that site and employed (after joining, before
  leaving), and only one site per day.
- Defaults 08:00–17:00 with a 60-minute break; a standard day is 8 hours
  (`STANDARD_DAY_MINUTES`). Half day defaults to 08:00–12:00, counts as **half pay and no OT**.
- `dayFraction` and `otMinutes` are stored and used by payroll and the labour estimate.
- **Locked once paid**: a day inside an active pay run can't change ("Already paid in PR-....
  Cancel that pay run to change this day").
- Saving the day sheet reloads the month grid (`SiteAttendance` / `reloadKey`).

## Labourer count for daily progress (2026-11-28)

The daily progress form starts its "labourers" number from the attendance of that site and day:
`PRESENT` plus `HALF_DAY`, rows not deleted (`defaultLabourCount` in `site-progress.service.ts`).
`ABSENT`, `LEAVE` and other sites do not count. It is a starting point only: the person adding the
progress may change it. The client sees the number, never who was there (see `client-portal`).

## Open work

- None recorded.
