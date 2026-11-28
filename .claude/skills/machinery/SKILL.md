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
- "No meter" with a reading still typed is refused ("Choose hours or km first"); the form keeps
  the reading field on screen so it can be cleared (2026-11-27).
- Registration and serial numbers are unique across machines.
- Repair and service cost counts for the site **chosen on the maintenance form** ("Charge cost
  to site", `machine_maintenance.siteId`; empty = no site). Decided 2026-11-27. Only sites the
  machine had been on by the repair date can be chosen (`sitesVisitedBy`); the form suggests
  where it was that day (`siteOnDate`). A recorded repair cannot be edited.
- A site **can** be completed or cancelled with machines on it (changed 2026-11-28). They stay on
  it and show **Waiting to return** (`isWaitingToReturn`: on a COMPLETED/CANCELLED site, in
  service). They can only move out, dated the day they arrive; nothing moves into a finished site
  (`openSite`, which locks the site row). Machines list filter `waitingToReturn`; dashboard line
  (`countMachinesWaitingReturn`); the site edit form warns (`countMachinesAtSite`).
- Forms use one **Location** list (`LocationField`): Main store, then ongoing sites. It writes
  `locationType` + `siteId` (or `toType`/`toSiteId`, `foundType`/`foundSiteId`), so schemas are unchanged.

## Open work

- Fuel logs: where they go was asked during product Step 4 and never answered (backlog).
