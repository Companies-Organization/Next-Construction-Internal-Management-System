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

## Rate limits

- DB (survive restarts), `src/server/auth/db-rate-limit.ts`: sign-in 10 per IP per 15 min,
  20 per account per hour; refresh 60 per IP per minute.
- Memory (`src/server/auth/rate-limit.ts`): `api` and `actions`, 300 per IP per minute.
- Account lockout: 5 failed sign-ins lock the account for 15 minutes (`LOCKOUT` in
  `rate-limit.ts`, applied in `auth.service.ts`).

## Roles

`ADMIN`, `MANAGER`, `ACCOUNTANT`, `SITE_SUPERVISOR` (`src/lib/auth/roles.ts`). `isRoleAllowed`
lets ADMIN do everything (`src/server/auth/policy.ts`). **Every module is ADMIN-only today**;
other roles are backlog. Checks are in each action and page, never only in the menu
(`src/lib/nav.ts` filters the menu for display).

## Headers and data

- `src/server/http/security-headers.ts`, applied in `src/proxy.ts`: CSP with a script nonce
  and `'strict-dynamic'` in production; dev allows `'unsafe-inline' 'unsafe-eval'` (HMR has no
  nonce); styles use `'unsafe-inline'` (MUI). COOP, CORP and HSTS are production-only (COOP
  caused a dev reload loop).
- Taint (`src/server/security/taint.ts`): the private key, the DB URL and user rows can't reach
  the client.
- Uploads: `src/lib/files.ts` `PURPOSE_RULES` (type and size per purpose), content sniffed by
  `src/server/storage/sniff.ts` (never trust the file name or browser type), served by
  `src/app/api/files/[id]` to signed-in users only.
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
