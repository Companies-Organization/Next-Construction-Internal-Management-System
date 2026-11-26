# Release queue

Finished work waiting for the owner to commit and deploy. Claude adds an entry at stage 7 of
the `work` skill. The owner removes it (or marks it shipped) after deploying.

Entry format:

```
## <yyyy-mm-dd> <title>   (size S/M/L)
- Work folder: .claude/work/<yyyy-mm-dd-slug>/
- Files: <main files changed>
- Migration: none | <ClassName> (run `npm run db:migrate` after deploy)
- Env changes: none | <VAR> (add to the server's .env before deploy)
- Review: GO (<date>) | not needed (S)
- Suggested commit message: <one line>
- Status: waiting for commit
```

---

<!-- Entries go below, newest first. -->
