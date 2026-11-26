# Plan: <title>

- Requirement: ./requirement.md
- Size: <S|M|L>
- Approved by the owner: <date or "not needed (M)">

## Tests first

| Rule   | Test file             | Test name   | Status                              |
| ------ | --------------------- | ----------- | ----------------------------------- |
| <rule> | `src/lib/<x>.test.ts` | `<it(...)>` | [ ] written [ ] failing [ ] passing |

## Changes

| #   | File                                   | Change                | Pattern skill              | Done |
| --- | -------------------------------------- | --------------------- | -------------------------- | ---- |
| 1   | `src/lib/<x>.ts`                       | <pure logic>          | backend-patterns           | [ ]  |
| 2   | `src/server/entities/<x>.entity.ts`    | <column>              | db-migrations              | [ ]  |
| 3   | `src/server/migrations/<ts>-<Name>.ts` | generated             | db-migrations              | [ ]  |
| 4   | `src/server/services/<x>.service.ts`   | <logic, audit, locks> | backend-patterns           | [ ]  |
| 5   | `src/app/(app)/<x>/actions.ts`         | <thin action, roles>  | backend-patterns, security | [ ]  |
| 6   | `src/components/<x>/...`               | <UI>                  | frontend-patterns          | [ ]  |
| 7   | `src/lib/strings/en.ts`                | <strings>             | frontend-patterns          | [ ]  |

## Live test steps

From `.claude/skills/<module>/live-tests.md` plus:

1. <step> → expect <result>

## Risks

- <risk and how it is handled>

## Outside the scope

- <...>

## Differences from the plan (filled in while building)

-

## Gates result

```
<paste the gates.sh summary>
```
