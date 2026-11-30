# Next Construction — internal management app

An internal app for one construction company in Sri Lanka. It covers employees, clients, sites,
machinery, workforce and attendance, payroll, suppliers and deliveries, and site costs.
One developer works on it (the owner). It is not public: no SEO, no marketing pages.

## Hard rules (read first)

1. **No git writes, ever.** Never commit, push, branch, stash, reset or open PRs. The owner
   does all git work on `main` by hand. Reading (`git status`, `git diff`, `git log`) is fine.
2. **Never start or stop the app or the dev database.** The owner runs `npm run dev` and
   `npm run db:up` themselves. Use the app they have running; if it is not up, ask. The
   **test** database is the exception: Claude may run `npm run test:db:up` / `test:db:down`.
3. **Never touch production.** No running, migrating, seeding or reading `.env.production` or
   `docker-compose.prod.yml` services. Prepare the steps (`release` skill); the owner runs them.
4. **Money is always size L** (payroll, wage payments, advances, client payments, supplier
   payments). Full pipeline, tests first, feature review must say GO.
5. **Ask before** `npm install` / adding packages, editing `.env`, reverting migrations,
   `db:seed:demo -- --reset`, `keys:generate -- --force`, or any Docker prune or remove.
6. Every UI string goes in `src/lib/strings/en.ts`. Formats: LKR, Asia/Colombo, DD/MM/YYYY.

`.claude/hooks/guard_bash.py` blocks most of these and says what to do instead.

## Environments

|               | Development                                            | Test                                                                | Production                                                            |
| ------------- | ------------------------------------------------------ | ------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Settings      | `.env` (from `.env.example`)                           | `.env.test` (committed, no secrets)                                 | `.env.production` on the server only (from `.env.production.example`) |
| Database      | `nextcon-db-dev`, port 5433 (`docker-compose.dev.yml`) | `nextcon-db-test`, port 5434, in memory (`docker-compose.test.yml`) | `nextcon-db-prod`, not published (`docker-compose.prod.yml`)          |
| Who starts it | Owner                                                  | Claude or owner                                                     | Owner, by hand                                                        |
| Used for      | Daily work, live tests                                 | `npm run test:int` (integration tests)                              | Real company data (not live yet)                                      |

Scripts pick their env file from `NODE_ENV` (`scripts/_env.ts`); test mode reads only
`.env.test`, and integration tests refuse any database but `localhost:5434/nextcon_test`.

## Stack

Next.js 16 (App Router, `src/proxy.ts` instead of middleware), TypeScript strict, MUI 7,
Material React Table, React Hook Form + Zod 4, PostgreSQL 16, TypeORM 1.1 (migrations and
entities; most reads are SQL), jose (RS256 JWT), argon2, decimal.js, dayjs, Vitest. Production is
Docker on one server, deployed by hand (`Dockerfile`).

## Layout

| Path                                   | What lives there                                                           |
| -------------------------------------- | -------------------------------------------------------------------------- |
| `src/app/(app)/<section>/`             | Pages, `actions.ts` (thin server actions), client views                    |
| `src/app/api/`                         | Route handlers: `auth/*`, `files`, `health`, `vitals`                      |
| `src/server/services/*.service.ts`     | All business logic (`server-only`)                                         |
| `src/server/entities/`                 | TypeORM entities, exported from `index.ts`                                 |
| `src/server/migrations/`               | Migrations, registered in `index.ts`                                       |
| `src/server/auth/`, `src/server/http/` | Sessions, JWT, roles, rate limits, `api()` wrapper, headers                |
| `src/lib/`                             | Code shared by client and server: enums, pure maths, Zod schemas, strings  |
| `src/components/`                      | Shared UI (`data-table`, `form`, `feedback`, `layout`, per-module folders) |
| `scripts/`                             | migrate, generate-migration, seed, seed-demo, generate-keys                |

## Commands

| Command                                           | Use                                                      |
| ------------------------------------------------- | -------------------------------------------------------- |
| `.claude/scripts/gates.sh`                        | All checks; run before saying work is done               |
| `.claude/scripts/gates.sh --quick <file>`         | Typecheck + one test file while working                  |
| `npm run typecheck` / `npm run lint` / `npm test` | Single checks                                            |
| `npm run db:migration:generate -- AddThing`       | New migration from entity changes (needs the owner's DB) |
| `npm run db:migrate`                              | Apply migrations to the owner's dev DB                   |

Dev DB: container `nextcon-db-dev`, port 5433. App: http://localhost:3000.

## How work runs

Use the **`work`** skill for any change bigger than a typo. Sizes:

- **S**: one file or a small fix, no schema or money. Do it, run `gates.sh`, report.
- **M**: a feature inside one module. Requirement, plan, build, gates, review.
- **L**: schema changes, several modules, auth or security, or **any money**. All stages,
  including the live test and the feature review.

Each piece of work gets a folder `.claude/work/<yyyy-mm-dd-slug>/` (git-ignored) holding
`requirement.md`, `plan.md` and `review.md`. The last stage hands over to the owner: they
commit, and Claude adds an entry to `cicd/RELEASE-QUEUE.md`.

## Skills

| Skill               | When                                                                   |
| ------------------- | ---------------------------------------------------------------------- |
| `work`              | Every non-trivial change: the pipeline and its templates               |
| `feature-review`    | The GO/NO-GO gate at the end of M and L work                           |
| `db-migrations`     | Any entity or schema change                                            |
| `release`           | Building and deploying the Docker image by hand                        |
| `backend-patterns`  | Services, actions, SQL, transactions, audit, errors                    |
| `frontend-patterns` | Pages, forms, tables, dialogs, strings                                 |
| `security`          | Auth, roles, CSRF, CORS, headers, rate limits, files                   |
| `testing`           | What to test, where tests live, live tests                             |
| `people`            | Employees, users, roles                                                |
| `clients-sites`     | Clients, sites, payment stages, client payments, site costs, dashboard |
| `machinery`         | Machines, statuses, moves, maintenance                                 |
| `workforce`         | Assignments, attendance                                                |
| `payroll`           | Pay runs, wage payments, advances (money: always L)                    |
| `suppliers`         | Suppliers, deliveries, supplier payments (money: always L)             |
| `client-portal`     | Portal sign-ins, `/portal`, client payment requests (money: always L)  |
| `documents`         | Proposals, quotations, invoices, letterhead, PDFs (money: always L)    |

New module: add a skill in `.claude/skills/<module>/` (SKILL.md, live-tests.md, "Open work")
and a row in this table.

## Agents

`planner` (plans, read-only), `developer` (builds and tests, never commits), `live-tester`
(checks the owner's running app, no code edits), `reviewer` (feature review, read-only apart from
`review.md`). Definitions are in `.claude/agents/`.

## Tracking

- `cicd/BACKLOG.md`: ideas and open questions, newest first.
- `cicd/RELEASE-QUEUE.md`: finished work waiting for the owner to commit and deploy.

## Style

Small functions, no comments that only repeat the code. Money stays as decimal strings and is
handled with decimal.js (`src/lib/site-money.ts`, `src/lib/money.ts`), never JS numbers. Use
async `params`. Prettier and ESLint (including jsx-a11y) must pass.
