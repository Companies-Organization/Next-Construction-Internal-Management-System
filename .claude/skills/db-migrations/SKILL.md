---
name: db-migrations
description: How to change the Next Construction database — entities, the custom migration generator, registering migrations, constraints (Check, Exclusion, sequences), drift checks, and what needs the owner's permission. Use for any entity, column, index or constraint change.
---

# Database migrations

PostgreSQL 16 with TypeORM 1.1. `synchronize` is off; every schema change is a migration.

## Steps

1. Change or add the entity in `src/server/entities/`. Business tables extend `AuditedEntity`
   (`base.entity.ts`: uuid `id`, `createdAt`, `updatedAt`, `createdBy`, `updatedBy`,
   `deletedAt` soft delete). Export it from `src/server/entities/index.ts`.
2. The owner's dev DB must be running (never start it yourself) and up to date:
   `npm run db:migrate`.
3. Generate: `npm run db:migration:generate -- AddThing` (PascalCase). The script
   (`scripts/generate-migration.ts`) compares entities with the live DB, writes
   `src/server/migrations/<timestamp>-AddThing.ts` and registers it in
   `src/server/migrations/index.ts`. It removes duplicate `CREATE TYPE` lines for shared enums.
4. Read the generated SQL. Hand-add what TypeORM can't produce:
   - `EXCLUDE USING gist (...)` constraints (needs `btree_gist`; see `AddAttendance`,
     `AddPayroll` for examples)
   - sequences for document numbers (`CREATE SEQUENCE "site_no_seq" START 1`) and backfills
5. Apply: `npm run db:migrate`. Then run the generator again with a throwaway name: it must
   say "No changes in entities" (no drift). `gates.sh` checks this too.
6. Run `npm run test:db:up && npm run test:int`: the test DB applies every migration from
   zero, so a broken migration fails there.
7. Check `down()` undoes `up()` in reverse order. **Do not run** `npm run db:migrate:revert`
   without asking the owner (the hook blocks it).

## Conventions (from the existing migrations)

- Soft delete: `deletedAt`; queries add `"deletedAt" IS NULL`.
- Money columns: `numeric(14,2)` (most) or `numeric(12,2)`; quantities and days use other
  scales (`numeric(12,3)`, `numeric(3,2)`). Read as text (`::text`), handled as strings.
- Enums: Postgres enums named after the column; values match the `src/lib/*` constant arrays.
- Document numbers come from DB sequences, formatted in `src/lib/*` (`formatPayRunNo`,
  `formatDeliveryNo`, `formatDocumentNo`, ...). Never `MAX()+1`. `AddDocuments` (2026-11-28) added
  `proposal_no_seq`, `quotation_no_seq` and `invoice_no_seq` by hand (the generator does not emit
  sequences).
- Business rules that must hold under concurrency go in the DB: `@Check`, `@Exclusion`,
  partial unique indexes (e.g. no overlapping assignments, no overlapping pay runs).

## Existing migrations (in order)

InitAuth, AddEmployees, AddClients, AddSites, AddMachines, AddAttendance, AddPayroll,
AddSuppliers, AddAuthTokens, AddRepairSite, AddClientRole, AddClientPortal, AddSitePlanAndProgress.

## Production

Migrations run with `docker compose -f docker-compose.prod.yml run --rm migrate` before the
new app starts, by the owner (see `release`). Claude never runs them.
A migration that rewrites a large table or drops data is size L and must be listed in
`cicd/RELEASE-QUEUE.md` with a backup step.
