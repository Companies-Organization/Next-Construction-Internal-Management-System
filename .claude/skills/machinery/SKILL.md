---
name: machinery
description: Machines and equipment in the Next Construction app — machine records, the status flow (WORKING to LOST/DISPOSED), moves between the store and sites, maintenance and repairs with meters, and categories. Use for anything under /machines or /admin/machine-categories.
---

# Machinery

Rules verified in code on 2026-11-26.

## Where

| What                      | Where                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------ |
| Constants and status flow | `src/lib/machines.ts` (+ test)                                                                   |
| Schema                    | `src/lib/validation/machine.ts` (+ test)                                                         |
| Service                   | `src/server/services/machine.service.ts`                                                         |
| Screens                   | `src/app/(app)/machines/`, `src/app/(app)/admin/machine-categories/`                             |
| Entities                  | `machine`, `machine-movement`, `machine-maintenance`, `machine-status-event`, `machine-category` |

## Rules

- Number `MCH-0001` (`formatMachineNo`). Location `STORE` or `SITE`. Meter `NONE`, `HOURS`, `KM`.
- Status flow (`allowedNextStatuses`):

  | From           | To                                       |
  | -------------- | ---------------------------------------- |
  | WORKING        | UNDER_REPAIR, BROKEN, MISSING, DISPOSED  |
  | UNDER_REPAIR   | WORKING, BROKEN, MISSING, DISPOSED       |
  | BROKEN         | WORKING, UNDER_REPAIR, MISSING, DISPOSED |
  | MISSING        | WORKING, BROKEN, LOST                    |
  | LOST, DISPOSED | final, nothing                           |

- "In service" = WORKING, UNDER_REPAIR or BROKEN (`isInService`). Only in-service machines can
  be moved or get maintenance.
- A move must go somewhere new, to an open site, not before the machine's last move, and the
  "moved by" employee must be active.
- Maintenance types `SERVICE`, `REPAIR`, `INSPECTION`; not before the purchase date; meter
  readings only if the machine has a meter.
- Registration and serial numbers are unique across machines.
- Repair cost counts against the site the machine was on that day (see `clients-sites`).
- A site can't be completed or cancelled while machines are on it (`countMachinesAtSite`).

## Open work

- Fuel logs: where they go was asked during product Step 4 and never answered (backlog).
