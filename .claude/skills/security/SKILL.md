---
name: security
description: Security model of the Next Construction app — RS256 access JWT and rotating refresh tokens, cookies, CSRF double-submit, CORS, the api() route wrapper, rate limits, roles, CSP and headers, taint, file uploads, audit and the security log. Use when touching auth, sessions, roles, /api routes, file uploads, headers or anything a user could abuse. Always size L.
---

# Security

Decided and built 2026-11-26. Any change here is **size L**.

## Sign-in and tokens

- Access token: RS256 JWT, 15 minutes (`ACCESS_TOKEN_MINUTES`), claims include `sid` (the
  sign-in) and `tv` (token version). Made and checked in `src/server/auth/jwt.ts`; public key at
  `/.well-known/jwks.json`. Keys: `npm run keys:generate` (never with `--force` unasked).
- Browser: cookie `nc_at` (HttpOnly, SameSite=Lax). API clients: `Authorization: Bearer`.
- Refresh token: opaque, stored hashed in `refresh_tokens`, rotated on every use, 30-second
  grace for parallel refreshes, **reuse of an old token revokes the whole family**. Cookie
  `nc_rt` (HttpOnly, SameSite=Strict, path `/api/auth` only). Logic in
  `src/server/services/token.service.ts`.
- **Lock order (2026-11-27): the user row first, then that user's tokens.** Anything that adds
  or revokes a refresh token calls `lockUser` first in its transaction (user changes hold the
  row `FOR UPDATE` already). Otherwise a refresh can deadlock with a user change, or a token
  saved at the same moment survives a sign-out or password reset. `issueSession` returns null
  when the account changed after the password check, and the records of a successful sign-in
  (`recordSignIn`) are saved in the same transaction as the session. Test: `token.int.test.ts`.
- Expired access token on a page request (`src/proxy.ts`, `src/server/http/session-gate.ts`):
  307 to `/api/auth/session-refresh`. GET renews and returns to the page; POST (a server action,
  same origin only) renews and 307s the submit back with its data. If it can't be renewed the
  submit goes on with `?session=ended` and the action answers "Please sign in again".
- `SessionKeeper` refreshes on page load, every minute when due and on tab focus (12 minutes
  since the last real refresh).
- `getSession()` (`src/server/auth/session.ts`) re-checks the user in the DB on every request:
  active, `tokenVersion`, current role (never the token's), sign-in not revoked.
- Routes: `src/app/api/auth/{login,refresh,session-refresh,logout,logout-all,me}`.
  `SessionKeeper.tsx` refreshes in the browser; `apiFetch` (`src/lib/http/api-fetch.ts`) sends
  the CSRF header and retries once after a refresh.
- Screens: "My sessions" (`/account/sessions`) and "Security log" (`/admin/security-log`).

## Requests

- `api()` wrapper (`src/server/http/api.ts`) for every route handler: CORS from `CORS_ORIGINS`,
  per-IP memory rate limit, CSRF (`'full'` = origin + double-submit token; `'origin'` for
  sign-in), JSON errors, `Cache-Control: no-store`. Export `OPTIONS = preflight`.
- CSRF double-submit: readable cookie `nc_csrf` + header `X-CSRF-Token`. Server actions rely on
  Next's origin check plus `serverActions.allowedOrigins`.
- Client IP: the **last** `X-Forwarded-For` entry (`src/server/http/client-ip.ts`); the first
  can be faked.

## Forms before the page is ready

Every page form has `method="post"` and keeps its submit button disabled until
`useHydrated()` (`src/components/form/use-hydrated.ts`) is true, so a press before the script
loads can't put fields (passwords, NIC, bank account) in the address (defect N5, fixed
2026-11-27). Test: `src/app/forms-before-ready.test.ts`; add every new page form to it.
Dialog forms (`FormDialog`) only exist once the script runs.
Record forms with an edit mode use `useSubmitBlocked(formState, isEdit)` for Save: it reads
`isDirty` on every render, so a change made while the page loads still enables Save (defect N6,
fixed 2026-11-27).

## Rate limits

- DB (survive restarts), `src/server/auth/db-rate-limit.ts`: sign-in 10 per IP per 15 min,
  20 per account per hour; refresh 60 per IP per minute.
- Memory (`src/server/auth/rate-limit.ts`): `api` and `actions`, 300 per IP per minute.
- Account lockout: 5 failed sign-ins lock the account for 15 minutes (`LOCKOUT` in
  `rate-limit.ts`, applied in `auth.service.ts`).

## Roles

`ADMIN`, `MANAGER`, `ACCOUNTANT`, `SITE_SUPERVISOR` (staff) and `CLIENT` (portal user, 2026-11-28;
`src/lib/auth/roles.ts`). `isRoleAllowed` lets ADMIN do every **staff** check; an empty list means
any staff role; CLIENT passes only a list that names CLIENT, and ADMIN does not pass a CLIENT-only
list (`src/server/auth/policy.ts`). Portal code uses `requireClient` / `requirePageClient` and
scopes SQL by the session's `clientId` (see `client-portal`). Test: `src/app/client-role-locked.test.ts`. **Every module is ADMIN-only today**,
except what a SITE_SUPERVISOR may use since 2026-11-28: `/my-sites`, the plan and daily progress of
the sites where their linked employee is the supervisor (`src/app/(app)/site-work/actions.ts`,
checked in `site-work.service.ts`), the account pages and the file routes for `PROGRESS_PHOTO`.
`/dashboard` sends them to `/my-sites`. `client-role-locked.test.ts` reads every guard in `src/app`
(inline lists such as `['ADMIN', 'CLIENT']` are read whole) and fails if a page, action or route
outside its allow-lists admits CLIENT or SITE_SUPERVISOR. Other roles are backlog. Checks are in each action and page, never only in the menu
(`src/lib/nav.ts` filters the menu for display).

## Headers and data

- `src/server/http/security-headers.ts`, applied in `src/proxy.ts`: `frame-src blob:` only (the
  document PDF viewer, 2026-11-29); `frame-ancestors 'none'` and `object-src 'none'` stay. CSP with a script nonce
  and `'strict-dynamic'` in production; dev allows `'unsafe-inline' 'unsafe-eval'` (HMR has no
  nonce); styles use `'unsafe-inline'` (MUI). COOP, CORP and HSTS are production-only (COOP
  caused a dev reload loop).
- Taint (`src/server/security/taint.ts`): the private key, the DB URL and user rows can't reach
  the client.
- Uploads: `src/lib/files.ts` `PURPOSE_RULES` (type and size per purpose), content sniffed by
  `src/server/storage/sniff.ts` (never trust the file name or browser type), served by
  `src/app/api/files/[id]` to signed-in users only. ADMIN: any file. CLIENT: files tied to their
  client (`clientCanReadFile`). SITE_SUPERVISOR: progress photos of their sites and their own fresh
  uploads (`supervisorCanReadFile`); uploads `PROGRESS_PHOTO` only. Anything else is 404. `LETTERHEAD_LOGO` (PNG/JPEG, 2 MB) is
  ADMIN-only (2026-11-28).
- PDFs: `src/app/api/documents/[id]/pdf` through the `api()` wrapper, ADMIN only (401 without a
  token, 403 for other roles); the browser fetches it with `apiFetch` (see `documents`).
- Storage (2026-11-29): `STORAGE_DRIVER=local|s3|cloudinary` (`src/server/storage/storage.ts`). S3 is a private
  AWS bucket (`https://<bucket>.s3.<region>.amazonaws.com/<key>`), each request signed by `aws4fetch`
  for the bucket's region; no public bucket URLs. Use an IAM user limited to Get/Put/DeleteObject on
  `<bucket>/*` plus ListBucket on the bucket (without it S3 answers a missing file with 403, not 404). Keys must match `YYYY/MM/<uuid>.<ext>`-style paths or are refused before any request.
  S3 error messages carry only the HTTP status. `S3_SECRET_ACCESS_KEY` is tainted. A missing object is
  `MissingFileError`, which `loadFile` turns into a quiet 404. (Cloudflare R2 was tried first and
  dropped the same day for AWS.)
- Cloudinary (2026-12-31): every file is `raw` + `authenticated`, up, down and deleted through signed
  calls to `api.cloudinary.com`; no delivery URL is made or stored. `CLOUDINARY_API_SECRET` is tainted.
  Changing driver does not move existing files.
- Passwords: argon2 (`src/server/auth/password.ts`).

## Audit

Business changes: `recordAudit` in the same transaction. Security events go to the same
`audit_logs` table and show on the Security log: `LOGIN_FAILED` and `ACCOUNT_LOCKED`
(`auth.service.ts`), `RATE_LIMITED`, `CSRF_REJECTED`, `ACCESS_DENIED` (`auditSecurityEvent` in
`src/server/http/api.ts`, also used by `runAction`), `TOKEN_REUSE_DETECTED` (refresh reuse;
the session is revoked with reason `REUSE_DETECTED` in `token.service.ts`).

## Known trade-off

With `loading.tsx` streaming, `forbidden()` shows "No access" with HTTP 200; actions and API
answer 403. Accepted 2026-11-26.

## Checklist

- [ ] new route uses `api()` and `requireRole` inside
- [ ] new action checks the role inside `runAction`
- [ ] no secret or entity row reaches the client
- [ ] limits and audit for anything that can be guessed or repeated
- [ ] tests in `src/server/auth/*.test.ts` or `src/server/http/*.test.ts`
