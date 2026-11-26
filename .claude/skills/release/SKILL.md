---
name: release
description: How a Next Construction release reaches the one production server — the release queue, the checks before a release, building the Docker images, running migrations and the app by hand, and rolling back. Use when the owner asks to prepare or check a release, or when work reaches stage 7.
---

# Release (Docker on one server, by hand)

The owner releases by hand. Claude prepares and checks the release. Claude never runs commands
on the server, never pushes, and never commits.

## Before a release (Claude can do this)

1. Read `cicd/RELEASE-QUEUE.md`. List the entries waiting, their migrations and env changes.
2. Run `.claude/scripts/gates.sh` on the working tree. It must exit 0, including the build.
3. List new env variables against `.env.example` and `src/server/config/env.ts`. A variable
   that `env.ts` requires and the server lacks stops the app at start-up
   (`src/instrumentation.ts`).
4. If any entry has a migration, read it again: a destructive or slow migration needs a
   backup on the server first.
5. Give the owner the command list below, filled in.

## Commands for the owner (from `Dockerfile` and the README "Production" section)

```bash
docker build -t nextcon-app --build-arg DEPLOYMENT_ID=$(git rev-parse --short HEAD) .
docker build -t nextcon-migrate --target migrate .
docker run --rm --env-file .env.production nextcon-migrate
docker run -d -p 3000:3000 --env-file .env.production -v nextcon-storage:/app/storage nextcon-app
```

- Take a database backup (`pg_dump`) on the server before migrations. **To confirm**: where
  the owner keeps production backups.
- Uploads live in the `nextcon-storage` volume; never remove it.
- A reverse proxy (Caddy/Nginx) in front sets `X-Forwarded-For` and HTTPS.
- Check `/api/health` returns 200 after start.

## Rollback

- App only: start the previous image tag again.
- With a migration: restore the backup taken before the migration, then start the previous
  image. Running `down()` in production is a last resort and needs the owner's decision.
- **To confirm**: does the owner tag images by commit (e.g. `nextcon-app:<sha>`) to keep the
  previous one? Recommended.

## After the release

Mark the entries in `cicd/RELEASE-QUEUE.md` as shipped (with the date) when the owner says
it is deployed.
