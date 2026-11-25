# Next Construction — Internal Management System

Internal admin app (assets, labour, attendance, payroll) for Next Construction.
Next.js 16 (App Router) · MUI 7 · Material React Table · TypeORM 1.x · PostgreSQL 16 · JWT auth (jose) · argon2id.

> Phase 1 (foundation) is in place. The full deployment, backup and restore guide comes with Phase 7.

## Local setup

Requirements: Node 24+, Docker Desktop (or any PostgreSQL 16).

```bash
npm install
cp .env.example .env          # then fill JWT_SECRET and SEED_ADMIN_PASSWORD
npm run db:up                 # starts PostgreSQL 16 on localhost:5433
npm run db:migrate
npm run db:seed               # creates the first ADMIN (forced password change on first sign-in)
npm run db:seed:demo          # optional: realistic demo data for every module
npm run dev                   # http://localhost:3000
```

Generate a JWT secret with `openssl rand -base64 48`.

## Scripts

| Command                                    | What it does                                                 |
| ------------------------------------------ | ------------------------------------------------------------ |
| `npm run dev` / `build` / `start`          | Next.js dev server / production build / run build            |
| `npm run lint` · `typecheck` · `format`    | ESLint · TypeScript · Prettier                               |
| `npm test`                                 | Vitest unit tests                                            |
| `npm run db:up` / `db:down`                | Start / stop the dev PostgreSQL container                    |
| `npm run db:migrate` / `db:migrate:revert` | Apply pending / revert last migration                        |
| `npm run db:migration:generate -- Name`    | Diff entities against the DB, write a migration, register it |
| `npm run db:seed`                          | Idempotent seed (first admin, default lists)                 |
| `npm run db:seed:demo`                     | Demo data for every module; refuses if data already exists   |
| `npm run db:seed:demo -- --reset`          | **Deletes all business data**, then loads the demo data      |

## Environment variables

| Variable        | Purpose                           |
| --------------- | --------------------------------- |
| `DATABASE_URL`  | PostgreSQL connection string      |
| `JWT_SECRET`    | ≥ 32 chars; signs session cookies |
| `SESSION_HOURS` | Session lifetime (default 12)     |
| `APP_URL`       | Public base URL                   |
| `SEED_ADMIN_*`  | Used only by `db:seed`            |

## Architecture notes

- `src/server/services/` holds all business logic; server actions (`src/app/**/actions.ts`) and route handlers only validate, authorise and call services.
- Every page calls `requirePageRole`, every action/route handler calls `requireRole`. `src/proxy.ts` (Next 16's renamed middleware) is only a first redirect gate.
- Sessions: httpOnly cookie with a 12 h JWT. Each request re-checks the user in the DB (active + `tokenVersion`), so disabling a user, resetting a password or changing a role signs them out immediately.
- Login: 5 wrong passwords lock the account for 15 min; 10 attempts per IP per 15 min.
- Migrations only (`synchronize: false`). Every entity must be listed in `src/server/entities/index.ts`.
- All UI text lives in `src/lib/strings/en.ts` for future translation.
# nextconstruction_application
