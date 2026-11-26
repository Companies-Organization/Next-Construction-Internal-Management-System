---
name: backend-patterns
description: Server-side patterns of the Next Construction app — thin server actions with runAction and requireRole, server-only services, transactions with recordAudit, row locks and DB constraints, SQL list queries, AppError field errors, money as decimal strings, document numbers. Use when writing or changing anything in src/server or an actions.ts file.
---

# Backend patterns

Copy the nearest existing module. `clients` is the simplest full example; `payroll` and
`suppliers` show money and locking.

## Layers

| Layer      | File                                      | Does                                                           | Never does                  |
| ---------- | ----------------------------------------- | -------------------------------------------------------------- | --------------------------- |
| Pure logic | `src/lib/<module>.ts`                     | Maths and rules, no I/O, unit-tested                           | Import from `src/server`    |
| Schema     | `src/lib/validation/<module>.ts`          | Zod 4 input schemas, shared with forms                         | Business lookups            |
| Service    | `src/server/services/<module>.service.ts` | All logic with the DB, audit, locks                            | Read cookies or the session |
| Action     | `src/app/(app)/<section>/actions.ts`      | `'use server'`, validate, role, call service, `revalidatePath` | Business logic              |
| Route      | `src/app/api/**/route.ts`                 | Only for non-form clients (auth, files, health)                | Skip `api()`                |

Every service file starts with `import 'server-only';`.

## Server action (from `src/app/(app)/clients/actions.ts`)

```ts
const ROLES = ['ADMIN'] as const;

export async function createClientAction(raw: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(clientSchema, raw, async (input) => {
    const actor = await actorFor(ROLES); // role check + who is acting
    const created = await clients.createClient(await getDataSource(), input, actor);
    revalidatePath('/clients');
    return created;
  });
}
```

- `runAction` (`src/server/actions/safe-action.ts`) validates, rate-limits, and turns
  `AppError` / `ForbiddenError` into an `ActionResult`; unknown errors are logged and hidden.
- The role check stays **inside** each action (`requireRole` for reads, `actorFor` for writes)
  so it is visible at a glance. All modules are `['ADMIN']` today.
- Pages call `requirePageRole([...])` (`src/server/auth/require-role.ts`).

## Writes

```ts
return ds.transaction(async (em) => {
  await em.query(`SELECT id FROM suppliers WHERE id = $1 AND "deletedAt" IS NULL FOR UPDATE`, [id]);
  // check balances, then write
  await recordAudit(em, actor, {
    entityType: 'Supplier',
    entityId: id,
    action: 'UPDATE',
    oldValue,
    newValue,
  });
});
```

- One transaction per user action; `recordAudit(em, ...)` goes **inside** it
  (`src/server/services/audit.service.ts`).
- Lock the parent row (`FOR UPDATE`, or `.setLock('pessimistic_write')`) before checking a
  balance or a status. Lock several rows in id order (`ORDER BY id FOR UPDATE`, see
  `payroll.service.ts`) to avoid deadlocks.
- Rules that must hold under concurrency also live in the DB (`@Check`, `@Exclusion`,
  unique indexes). Catch the constraint error and turn it into an `AppError` with the field.
- Set `createdBy` / `updatedBy` from `actor.id`. Delete is soft (`deletedAt`), and a record
  with history is refused (`clientHasHistory`, `employeeHasHistory`).

## Errors

`throw new AppError('Please fix the highlighted fields.', { field: ['Message'] })`
(`src/server/auth/errors.ts`). Messages come from `src/lib/strings/en.ts`. The form shows
them on the field with `applyActionErrors`.

## Reads and lists

- Lists use `listQuerySchema` (`src/lib/validation/list-query.ts`) and the helpers in
  `src/server/services/list-helpers.ts`: `applySorting`, `filterValues`, `applyPaging`,
  `likePattern`, `dateRangeFilter`. They return `ListResult<Row>`.
- Most reads are SQL (`ds.query`) with `$1` parameters, `"deletedAt" IS NULL`, and money as
  `::text`. Never build SQL from user text.
- Many sites at once: grouped queries keyed by id (see `siteCosts` in
  `site-costs.service.ts`), not one query per row. Run independent queries with
  `Promise.all` (see `dashboard.service.ts`).
- Return small DTO objects, never entity rows (rows with secrets are tainted:
  `src/server/security/taint.ts`).

## Money and numbers

- Money is a decimal **string** with 2 places. Use `money`, `sumMoney`, `subMoney`, `cmpMoney`
  (`src/lib/site-money.ts`) or decimal.js. Never `Number()`, `parseFloat` or `+` on money.
- Form input goes through `moneyString` / `optionalMoney` (`src/lib/validation/common.ts`).
- Document numbers come from DB sequences, formatted by `formatXxxNo` in `src/lib/*`.
- Dates are `YYYY-MM-DD` strings; "today" is Asia/Colombo
  (`toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' })`).

## Checklist

- [ ] `server-only`, DTOs out, no entity rows to the client
- [ ] action: `runAction` + `requireRole`/`actorFor` + `revalidatePath`
- [ ] write: transaction + lock + `recordAudit`
- [ ] money as strings with decimal helpers
- [ ] AppError messages from `en.ts`
