# Next Construction — Internal Management System

Internal admin app (assets, labour, attendance, payroll) for Next Construction.
Next.js 16 (App Router) · MUI 7 · Material React Table · TypeORM 1.x · PostgreSQL 16 · JWT auth (jose) · argon2id.

> Phase 1 (foundation) is in place. The full deployment, backup and restore guide comes with Phase 7.

## Local setup

Requirements: Node 24+, Docker Desktop (or any PostgreSQL 16).

```bash
npm install
cp .env.example .env          # then fill SEED_ADMIN_PASSWORD
npm run keys:generate         # RSA key pair for access tokens, written to .env
npm run db:up                 # starts PostgreSQL 16 on localhost:5433
npm run db:migrate
npm run db:seed               # creates the first ADMIN (forced password change on first sign-in)
npm run db:seed:demo          # optional: realistic demo data for every module
npm run dev                   # http://localhost:3000
```

On a server, run `npm run keys:generate -- --print` and put the three `JWT_*` lines in the
server's environment. `-- --force` replaces existing keys (everyone has to sign in again).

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
| `npm run backup`                           | Encrypted database and file backup to Google Drive           |
| `npm run backup:open`                      | Decrypt the backup to `~/Desktop/nextcon-restore`            |
| `npm run backup:schedule`                  | Set up the daily 13:00 run on this Mac                       |
| `npm run keys:generate`                    | Create the RSA key pair for access tokens (writes `.env`)    |
| `npm run analyze`                          | Bundle analyzer (Turbopack, `next analyze`)                  |

## Environment variables

| Variable                             | Purpose                                                          |
| ------------------------------------ | ---------------------------------------------------------------- |
| `DATABASE_URL`                       | PostgreSQL connection string                                     |
| `APP_URL`                            | Public base URL (also the origin allowed to call the API)        |
| `JWT_PRIVATE_KEY` / `JWT_PUBLIC_KEY` | RSA key pair (base64 PEM) that signs / verifies access tokens    |
| `JWT_KEY_ID`                         | Name of the key pair (`kid`), for key rotation                   |
| `ACCESS_TOKEN_MINUTES`               | Access-token lifetime (default 15)                               |
| `REFRESH_TOKEN_DAYS`                 | Stay signed in this long after last use (default 7)              |
| `SESSION_MAX_DAYS`                   | Longest a sign-in can last (default 30)                          |
| `CORS_ORIGINS`                       | Other sites allowed to call `/api` from a browser (default none) |
| `STORAGE_DRIVER`                     | Uploads: `local` (default), `s3` or `cloudinary`                 |
| `CLOUDINARY_*`                       | `CLOUD_NAME`, `API_KEY`, `API_SECRET`, for `cloudinary`          |
| `SEED_ADMIN_*`                       | Used only by `db:seed`                                           |

## Architecture notes

- `src/server/services/` holds all business logic; server actions (`src/app/**/actions.ts`) and route handlers only validate, authorise and call services.
- Every page calls `requirePageRole`, every action/route handler calls `requireRole`. `src/proxy.ts` (Next 16's renamed middleware) is only a first redirect gate.
- See **Security** below for sign-in, tokens, CSRF, CORS, headers, rate limits and the audit log.
- Migrations only (`synchronize: false`). Every entity must be listed in `src/server/entities/index.ts`.
- All UI text lives in `src/lib/strings/en.ts` for future translation.

## Security

**Tokens**

- _Access token_: RS256 JWT (15 min) with `sub`, `role`, `tv` (token version), `mcp`, `sid` (session) and a `kid` header. Browsers get it in the `nc_at` cookie (HttpOnly, SameSite=Lax); API clients send `Authorization: Bearer <token>`. The public key is at `/.well-known/jwks.json`.
- _Refresh token_: 256 random bits in the `nc_rt` cookie (HttpOnly, SameSite=Strict, `Path=/api/auth`). Only its SHA-256 hash is stored (`refresh_tokens`). Each refresh **rotates** it; replaying a retired token (outside a 30-second two-tab grace window) revokes the whole session and logs `TOKEN_REUSE_DETECTED`.
- Every request re-checks the user (active, `tokenVersion`, current role) and that the session is not revoked, so sign-out, disabling a user, resetting a password or changing a role take effect at once.
- The app refreshes in the background every ~12 minutes and when a sleeping tab wakes; an expired page visit goes through `/api/auth/session-refresh`.

**API**

| Endpoint                     | What it does                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------------ |
| `POST /api/auth/login`       | `{ identifier, password }` → `{ accessToken, tokenType, expiresIn, user }` + cookies |
| `POST /api/auth/refresh`     | New access + refresh pair (rotation). `409` = another tab just did it; retry         |
| `POST /api/auth/logout`      | Ends this session                                                                    |
| `POST /api/auth/logout-all`  | Ends every session of the user                                                       |
| `GET /api/auth/me`           | The signed-in user (cookie or Bearer)                                                |
| `GET /.well-known/jwks.json` | Public key for verifying access tokens                                               |

**CSRF**: state-changing `/api` requests must come from this app's origin (or `CORS_ORIGINS`); cookie-authenticated ones must also send the `nc_csrf` cookie value in `X-CSRF-Token` (`apiFetch` in `src/lib/http/api-fetch.ts` does this). Bearer requests are exempt. Server actions use Next.js's built-in origin check.

**CORS**: only for `/api`, only for origins in `CORS_ORIGINS` (never `*`), with credentials.

**Headers**: CSP with a per-request nonce for scripts (`'strict-dynamic'`; looser only in development), `frame-ancestors 'none'`, HSTS and Cross-Origin-Opener-Policy in production, CORP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`.

**Rate limits**: sign-in 10 per IP / 15 min and 20 per account / hour, token refresh 60 per IP / min (stored in PostgreSQL, shared by all servers); other API calls and server actions 300 per IP / min (in memory). Plus account lockout: 5 wrong passwords lock the account for 15 minutes. The client IP is the **last** `X-Forwarded-For` entry, i.e. the one your reverse proxy added; run the app behind exactly one proxy that sets it.

**Audit log**: every data change, plus `LOGIN`, `LOGIN_FAILED`, `ACCOUNT_LOCKED`, `LOGOUT`, `LOGOUT_ALL`, `SESSION_REVOKED`, `TOKEN_REUSE_DETECTED`, `PASSWORD_CHANGE`, `PASSWORD_RESET`, `RATE_LIMITED`, `CSRF_REJECTED`, `ACCESS_DENIED`. Admins read it under **Administration → Security log**; everyone manages their devices under **My sessions**.

## Environments

|          | Development                  | Test                                        | Production                                                       |
| -------- | ---------------------------- | ------------------------------------------- | ---------------------------------------------------------------- |
| Settings | `.env` (copy `.env.example`) | `.env.test` (committed, no secrets)         | `.env.production` on the server (copy `.env.production.example`) |
| Database | `npm run db:up` (port 5433)  | `npm run test:db:up` (port 5434, in memory) | `db` service in `docker-compose.prod.yml`                        |
| Run      | `npm run dev`                | `npm run test:int`                          | see below                                                        |

Scripts (`db:migrate`, `db:seed`, …) choose their env file from `NODE_ENV` (`scripts/_env.ts`).
Test mode reads only `.env.test`, and integration tests refuse any database except the test one.

## Production

```bash
cp .env.production.example .env.production      # first time: fill in every CHANGE_ME, chmod 600
export DEPLOYMENT_ID=$(git rev-parse --short HEAD)
docker compose -f docker-compose.prod.yml --profile tools build
docker compose -f docker-compose.prod.yml up -d db
docker compose -f docker-compose.prod.yml run --rm migrate     # every deploy
docker compose -f docker-compose.prod.yml run --rm seed        # first time only: the first admin
docker compose -f docker-compose.prod.yml up -d app            # listens on 127.0.0.1:3000
```

Back up before each deploy: `docker compose -f docker-compose.prod.yml exec -T db pg_dump -U nextcon -Fc nextcon > backups/prod-$(date +%F).dump`.

- The image runs the standalone server as a non-root user, with a `/api/health` health check and uploads in the `/app/storage` volume. Configuration comes from the environment at run time, so one image serves every environment.
- Nginx (in `docker-compose.prod.yml`) serves HTTPS; see `deploy/NGINX-DOCKER-EC2.md`.
- Running more than one app server: give them the same `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` (`openssl rand -base64 32`).
- `src/instrumentation.ts` checks the configuration at start-up (a missing setting stops the server with a clear message) and logs every unhandled server error as one JSON line with the "Reference" users see on the error page.
- Real-user Core Web Vitals (LCP, INP, CLS…) are logged as `web-vital` JSON lines.

## Next.js practices applied

Following the official production checklist, data-security, CSP, authentication, error-handling and self-hosting guides:

- **Data access**: every service is `server-only`; actions and route handlers re-check the user and role themselves; services return small DTOs, and React **taint** (`experimental.taint`) blocks the private key, the database URL and user rows (password hash) from ever reaching the browser.
- **Server Actions**: Next's origin check, `serverActions.bodySizeLimit: '1mb'`, `allowedOrigins` from `SERVER_ACTIONS_ALLOWED_ORIGINS`, rate limited.
- **Errors**: `global-error.tsx`, a per-section `error.tsx` (keeps the menu, offers Try again), `not-found.tsx`, and `forbidden.tsx` via `forbidden()` (`experimental.authInterrupts`).
- **Loading**: `loading.tsx` streams a skeleton at once on every navigation; dashboard queries run in parallel.
- **Bundles**: `optimizePackageImports` for the date pickers, table and dayjs (MUI core/icons are optimised by default); Excel export loads on demand; no browser source maps in production.
- **Headers**: nonce CSP (prefetches skipped, as the CSP guide shows), HSTS, `poweredByHeader: false`. No SEO setup: this is an internal app.
- **Accessibility**: full `jsx-a11y` recommended rules, a "Skip to content" link, labelled controls.
- **Deploys**: `output: 'standalone'`, `deploymentId` for version-skew protection, `X-Accel-Buffering: no` so proxies stream pages.

Deliberately not enabled:

- **Cache Components / PPR** — every page is per-user and must be fresh, and a nonce CSP needs dynamic rendering (the CSP guide notes PPR is incompatible with nonces).
- **`next/image`** for uploads — the files are private (signed-in only) and the image optimiser fetches without the user's session; plain `<img>` with lazy loading is used instead.
- **`typedRoutes`** — conflicts with MUI's `component={Link}` typing; it would need casts on every link.
- **React Compiler** — not yet verified with react-hook-form and Material React Table, which rely on mutable references; worth trying in a separate change with full testing.
- With streaming (`loading.tsx`), an admin-only page opened by another role shows "No access" but with HTTP 200 (the status is sent before the role check); API routes and actions still answer 403.
