---
name: work
description: The delivery pipeline for any change bigger than a typo in the Next Construction app — sizing (S/M/L), requirement, plan, build with tests first, gates, live test, feature review and hand-over to the owner (who commits). Use at the start of every feature, fix or refactor.
---

# Work pipeline

The owner works alone on `main` and does all git work. Claude never commits, pushes or
branches. Each piece of work is tracked in a folder instead of a branch:

`.claude/work/<yyyy-mm-dd-slug>/` with `requirement.md`, `plan.md`, `review.md`
(templates in this folder). The folder is git-ignored.

## Stage 0: size it

| Size  | Means                                                               | Stages            |
| ----- | ------------------------------------------------------------------- | ----------------- |
| **S** | One or two files, no schema change, no money, no auth               | 3, 4, 7           |
| **M** | A feature inside one module, may add a column                       | 1–5, 6 (light), 7 |
| **L** | Schema across tables, several modules, auth/security, **any money** | All, strictly     |

Money is **always L**: pay runs, wage payments, advances, client payments, supplier payments,
site costs and anything that changes an amount. When unsure, go one size up.

Create the work folder (S may skip it and report in chat). Write the size and the reason at
the top of `requirement.md`. **Do not create a branch.**

## Stage 1: requirement

Copy `requirement.md`. Fill in what the owner wants, in their words, and the acceptance
checks. Read the module skill (`people`, `clients-sites`, `machinery`, `workforce`, `payroll`,
`suppliers`) and quote the existing rules this touches. Ask the owner about anything open, at
most 4 questions at once, with a recommended answer for each. Do not guess a business rule:
mark it **to confirm**.

## Stage 2: plan

Use the `planner` agent for M and L. `plan.md` lists:

- files to change or add, with the pattern skill each follows
- the entity and migration change (see `db-migrations`)
- tests to write **first**, one line per rule
- the live-test steps from the module's `live-tests.md`
- risks, and what is **outside the scope**

Show the plan to the owner. For L, wait for an OK before building.

## Stage 3: build

Use the `developer` agent, or build yourself for S. Order:

1. Write or extend the unit tests for each rule in the plan (`src/lib/*.test.ts`,
   `src/lib/validation/*.test.ts`). Watch them fail.
2. Pure logic in `src/lib/`, then the entity and migration, then the service, then the action,
   then the UI and strings.
3. Tick each item in `plan.md` as it is done. Note anything that differs from the plan.
4. While working: `.claude/scripts/gates.sh --quick <test-file>`.

## Stage 4: gates

Run `.claude/scripts/gates.sh` (whole project). It must exit 0. Paste its summary into
`plan.md`. If a gate fails, fix it; never skip it to get green. `--no-build` is allowed for S.

## Stage 5: live test (M and L)

Use the `live-tester` agent against **the owner's running app** (http://localhost:3000).
Never start the app or the database. If it is not running, ask the owner to start it.

- For L, take a backup first: `.claude/scripts/live/db-backup.sh`.
- Use the test users from `.claude/scripts/live/test-users.ts`.
- Follow the module's `live-tests.md`, plus the new steps from `plan.md`.
- Remove any test data afterwards, or restore the backup (ask the owner before restoring).

## Stage 6: feature review (M light, L full)

Use the `reviewer` agent and the `feature-review` skill. It writes `review.md` with a verdict.
**NO-GO** goes back to stage 3. M can treat MINOR findings as notes; L needs every MAJOR fixed.

## Stage 7: hand over

1. Update the module skill's "Open work" and any rule that changed (with today's date).
2. Add an entry to `cicd/RELEASE-QUEUE.md` (format at the top of that file), with a
   suggested commit message.
3. Move leftover ideas into `cicd/BACKLOG.md`.
4. Tell the owner: what changed, the gates result, the review verdict, migrations and env
   changes, and what is not done or not verified. **The owner commits.**

## Rules for every stage

- Never start or stop the dev server or the DB.
- Never edit `.env`; say which variable to add and where.
- Ask before `npm install`.
- Report what was **outside the scope** instead of quietly doing it.
