# Backlog

Ideas, open questions and known gaps, newest first. Each item has a size guess (S/M/L) and the
skill it belongs to. When work starts, move it into a `.claude/work/` folder and delete it here.

| Added      | Item                                                                               | Size | Skill            | Notes                                       |
| ---------- | ---------------------------------------------------------------------------------- | ---- | ---------------- | ------------------------------------------- |
| 2026-11-26 | Roles other than ADMIN: decide what MANAGER, ACCOUNTANT and SITE_SUPERVISOR can do | L    | security, people | Every action uses `ROLES = ['ADMIN']` today |
| 2026-11-26 | Fuel logs for machines: where they go (machinery or site costs)?                   | M    | machinery        | Asked during Step 4, never answered         |
| 2026-11-26 | EPF/ETF deductions on payroll                                                      | L    | payroll          | Chosen "Not now" on 2026-11-25              |
| 2026-11-26 | Unit tests for `src/lib/validation/payroll.ts` and `supplier.ts`                   | S    | testing          | Other schemas have tests                    |
| 2026-11-26 | `vitest.config.mts` still sets `JWT_SECRET`; tokens are RS256 now                  | S    | testing          | To confirm: is it unused?                   |
| 2026-11-26 | `forbidden()` returns HTTP 200 under streaming (`(app)/loading.tsx`)               | S    | security         | Page still blocked; API gives 403           |
