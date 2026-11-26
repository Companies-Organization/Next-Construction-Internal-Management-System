# Feature review: <title>

- Date: <yyyy-mm-dd>
- Size: <M|L>
- Reviewer: reviewer agent
- Verdict: **GO** | **NO-GO**

## Summary

<Two or three sentences: what was checked and the result.>

## Findings

| #   | Severity                 | Area                                     | File:line | Finding | Fix |
| --- | ------------------------ | ---------------------------------------- | --------- | ------- | --- |
| 1   | BLOCKER/MAJOR/MINOR/NOTE | correctness/money/security/data/tests/UI |           |         |     |

## Checklist

- [ ] Acceptance checks in requirement.md all met
- [ ] Money: decimal strings only, totals reconcile, rounding to 2 places
- [ ] Every write is in a transaction with `recordAudit`
- [ ] Roles checked in each action (`requireRole` / `actorFor`)
- [ ] Concurrency: row locks or DB constraints where two users could clash
- [ ] Migration up and down both work; no drift
- [ ] Tests cover each rule and would fail if the rule broke (test-the-tests)
- [ ] Strings in `en.ts`; LKR, DD/MM/YYYY, Asia/Colombo
- [ ] gates.sh exit 0
- [ ] Live test done (L) or explained why not

## Test-the-tests

<For each key rule: what was broken on purpose (in thought or in a scratch copy) and whether a test caught it.>

## Outside the scope

<Things noticed that belong to other work. They go to cicd/BACKLOG.md.>
