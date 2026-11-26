---
name: feature-review
description: The GO/NO-GO review gate for finished M and L work in the Next Construction app — severities, the checklist (money, audit, roles, concurrency, migrations, tests), test-the-tests, and how to write review.md. Use at stage 6 of the work skill, or when the owner asks "is this ready?".
---

# Feature review

The reviewer reads the requirement, the plan and the diff (`git diff` plus new files from
`git status`) and writes `.claude/work/<slug>/review.md` using `../work/review.md`.
The reviewer changes no code.

## Severities

| Severity    | Means                                                                                     | Verdict effect                                        |
| ----------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| **BLOCKER** | Wrong money, data loss, security hole, broken migration, a failing gate                   | NO-GO                                                 |
| **MAJOR**   | A rule from the requirement is broken or untested, a race two users can hit, no audit row | NO-GO for L; for M, NO-GO unless the owner accepts it |
| **MINOR**   | Unclear UI text, missing edge-case test, small inconsistency with other pages             | GO; list as follow-up                                 |
| **NOTE**    | Suggestion or idea                                                                        | GO; may go to the backlog                             |

**GO** only when there are no BLOCKERs, no MAJORs (L), gates exit 0, and every acceptance
check is met.

## What to check

1. **Acceptance**: each check in `requirement.md`, one by one, against the code.
2. **Money** (see `payroll`, `suppliers`, `clients-sites`):
   - amounts are decimal strings, maths uses decimal.js (`src/lib/site-money.ts`); no
     `Number()`/`parseFloat` on money
   - totals reconcile: paid ≤ owed, allocations sum to the payment, nothing goes below zero
   - voids and cancels leave the balances right
3. **Writes**: in `ds.transaction(...)`, with `recordAudit(manager, ...)` in the same
   transaction (`src/server/services/audit.service.ts`).
4. **Concurrency**: `FOR UPDATE` (`lock: { mode: 'pessimistic_write' }`) on the parent row
   before checking a balance, or a DB constraint (`@Check`, `@Exclusion`, unique index).
5. **Roles**: every exported action in `actions.ts` calls `requireRole` or `actorFor` inside
   `runAction`. Nothing is trusted from the client (ids are re-checked in the service).
6. **Migrations**: generated, registered in `src/server/migrations/index.ts`, `down()` undoes
   `up()`, no drift (gates.sh "migrations" line).
7. **Tests**: each rule has a test. **Test-the-tests**: for the 2–3 most important rules, say
   what change to the code would break the rule and confirm a test would fail. A test that
   would still pass is a MAJOR.
8. **UI**: strings in `src/lib/strings/en.ts`, LKR / DD/MM/YYYY, errors shown on the field,
   follows the pages next to it (`frontend-patterns`).
9. **Security**: see the `security` skill for anything touching auth, files or `/api`.

## Reply format (agent)

At most 15 lines in chat: verdict, counts by severity, the BLOCKER/MAJOR lines, the path to
`review.md`, and "Outside the scope". The full detail goes in `review.md`.
