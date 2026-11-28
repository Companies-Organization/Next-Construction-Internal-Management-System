---
name: testing
description: How the Next Construction app is tested — Vitest unit tests for pure rules and Zod schemas, integration tests on the test database, tests-first order, gates.sh modes, test-the-tests, throwaway DB check scripts, and live tests against the owner's running app with test users and backups. Use when writing tests, deciding what to test, or running checks.
---

# Testing

## Unit tests (Vitest)

- Config: `vitest.config.mts`. Files: `src/**/*.test.ts`, next to the code. Node environment;
  `server-only` is aliased to an empty module so services can be imported.
- What has tests today: pure rules in `src/lib/` (`payroll`, `suppliers`, `site-costs`,
  `site-money`, `attendance`, `machines`, `nic`, `phone`, `nav`, ...), Zod schemas in
  `src/lib/validation/*.test.ts` (client, employee, machine, site, user), auth and HTTP in
  `src/server/auth/*.test.ts` and `src/server/http/*.test.ts`, `sniff.test.ts`, `audit.service.test.ts`.
- **Put rules in pure functions** in `src/lib/` so they can be tested without a DB. A service
  should mostly load rows, call the pure function, and save.
- Money tests compare strings (`'1250.00'`), never floats.

## Integration tests (test environment)

- Files `src/**/*.int.test.ts`, config `vitest.integration.mts`, settings only from
  `.env.test`. The database is `nextcon-db-test` (port 5434, in memory,
  `docker-compose.test.yml`); Claude may start and stop it.
- `npm run test:db:up` → `npm run test:int` → (`npm run test:db:down` when finished).
  The global setup (`src/test/integration-setup.ts`) refuses any other database and applies
  all migrations, so every run also proves the migrations work from zero.
- Open the DB with `openTestDb()` (`src/test/db.ts`). Give test rows unique keys
  (`randomUUID()`) and delete them in `afterAll`. Files run one at a time (shared DB).
- Example: `src/server/auth/db-rate-limit.int.test.ts`. Use this for service rules that need
  the DB: overpay blocks, row locks, exclusion constraints, voids and cancels.

## Order (from the `work` skill)

1. One test per rule in `plan.md`, written first, seen failing.
2. Edge cases: zero, the limit itself (e.g. 62 days, 90 % budget), one past the limit, voids,
   cancelled rows, half days.
3. Then the code, until green.

## Gates

`.claude/scripts/gates.sh` runs typecheck, lint, prettier check, Vitest, integration tests
(`int`, only when the test DB is up, else SKIP), the migration drift check, a secret scan and
`next build`. Modes:

| Command                                    | Runs                                                                       |
| ------------------------------------------ | -------------------------------------------------------------------------- |
| `gates.sh`                                 | Everything                                                                 |
| `gates.sh --quick src/lib/payroll.test.ts` | Typecheck + that test file                                                 |
| `gates.sh --affected`                      | Lint/prettier/tests only for files changed since `--base` (default `HEAD`) |
| `gates.sh --no-build` / `--no-db`          | Skip the build / the drift check                                           |

Exit 0 only when every blocking gate passed. The log is in `.claude/logs/`.

## Test-the-tests

For each important rule, ask "what one-line change would break this rule?" and check a test
would fail. If unsure, make the change in a scratch copy, run the test, undo it. The reviewer
does this at stage 6.

## DB check scripts

Prefer an integration test. For a one-off check only, write a throwaway
script in the scratchpad that uses `openDataSource()` from `scripts/_db.ts`, creates its own
data with a clear prefix (e.g. `ZZTEST`), checks, and deletes what it made. Never leave test
data behind. Never use `db:seed:demo -- --reset` for this.

## Live tests (M and L)

Against **the owner's running app** only (http://localhost:3000, DB on port 5433). Never start
either. Helpers in `.claude/scripts/live/`:

| Helper                           | Use                                                                        |
| -------------------------------- | -------------------------------------------------------------------------- |
| `db-backup.sh` / `db-restore.sh` | Backup before an L live test; restore only with the owner's OK             |
| `test-users.ts`                  | Create or remove `live.admin` (ADMIN) and `live.viewer` (SITE_SUPERVISOR)  |
| `token.sh`                       | Sign in through `/api/auth/login` and print a Bearer token for curl checks |

Each module skill has a `live-tests.md` with its standard checks.

## Open work

- No tests yet for `src/lib/validation/payroll.ts`; `supplier.ts` has them for payment rows
  only.
- `vitest.config.mts` sets `JWT_SECRET`, which RS256 no longer uses (**to confirm**, then remove).
