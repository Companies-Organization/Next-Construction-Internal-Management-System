---
name: release
description: How a Next Construction release reaches the one production server — the three environments, the release queue, checks before a release, docker-compose.prod.yml commands (build, migrate, seed, start), backups and rollback. Use when the owner asks to prepare or check a release, set up production, or when work reaches stage 7.
---

# Release (Docker on one server, by hand)

Three environments (set up 2026-11-26): development (owner's Mac, `.env`, port 5433), test
(Mac, `.env.test`, throwaway DB on 5434) and production (one server, `.env.production`,
`docker-compose.prod.yml`). **Production is not live yet.**

The owner releases by hand. Claude prepares and checks the release. Claude never runs
anything for production, never reads `.env.production`, never pushes, never commits.

## Before a release (Claude can do this)

1. Read `cicd/RELEASE-QUEUE.md`. List the entries waiting, their migrations and env changes.
2. Start the test DB if needed (`npm run test:db:up`) and run `.claude/scripts/gates.sh`.
   It must exit 0, including `int` and the build.
3. Compare new env variables in `src/server/config/env.ts` with `.env.production.example`;
   add any new one to the example (with a comment) and tell the owner to add it on the
   server. A missing required variable stops the app at start-up (`src/instrumentation.ts`).
4. If an entry has a migration, read it again: destructive or slow ones need the backup step.
5. Give the owner the commands below, filled in.

## First set-up on the server (owner)

1. Install Docker; clone the repo; `cp .env.production.example .env.production`, fill in every
   `CHANGE_ME` (keys: `npm run keys:generate -- --print` on any machine), `chmod 600`.
2. Nginx runs in `docker-compose.prod.yml` (service `nginx`, certbot for Let's Encrypt). Full steps, including a test on the Mac first: `deploy/NGINX-DOCKER-EC2.md`. URL: https://app.nextconstruction.lk.
3. Run the deploy commands below, plus `run --rm seed` once for the first admin.

## Deploy (owner, from `docker-compose.prod.yml`)

```bash
export DEPLOYMENT_ID=$(git rev-parse --short HEAD)
docker compose -f docker-compose.prod.yml exec -T db pg_dump -U nextcon -Fc nextcon > backups/prod-$(date +%F-%H%M).dump
docker compose -f docker-compose.prod.yml --profile tools build
docker compose -f docker-compose.prod.yml up -d db
docker compose -f docker-compose.prod.yml run --rm migrate
docker compose -f docker-compose.prod.yml up -d app
curl -fsS http://127.0.0.1:3000/api/health
```

- Skip the backup line on the very first deploy (no data yet).
- Images are tagged by commit (`nextcon-app:<sha>`), so the previous one stays for rollback.
- Volumes `nextcon_pg_prod` (database) and `nextcon_storage` (uploads): never remove them.
- **To confirm**: where backups are copied off the server (another disk, cloud).

## Rollback

- App only: `DEPLOYMENT_ID=<previous sha> docker compose -f docker-compose.prod.yml up -d app`.
- With a migration: restore the backup taken before it
  (`pg_restore --clean --if-exists` into the db container), then start the previous image.
  Running `down()` in production is a last resort and the owner's decision.

## After the release

Mark the entries in `cicd/RELEASE-QUEUE.md` as shipped (with the date) when the owner says
it is deployed.
