# Live tests: people

Against the owner's running app (http://localhost:3000). Sign in as `live.admin`
(`.claude/scripts/live/test-users.ts`). Name test records with the prefix `ZZTEST`.

1. Employees → New. Save with a birth date making them 17 → error on the birth date.
2. Enter an NIC that already belongs to someone → error naming that employee.
3. Pick a district outside the province → error on the district.
4. Save a valid `ZZTEST` employee → number `EMP-....`, shows in the list, history shows "Created".
5. Set status LEFT without a left date → error; with a date before the join date → error.
6. Sign in as `live.viewer` (SITE_SUPERVISOR) → `/employees` shows "No access"; the menu hides it.
7. Admin → Users: try to disable your own account → refused.
8. Reset `live.viewer`'s password → on next sign-in they must change it.
9. Clean up: delete the `ZZTEST` employee (no history) and run `test-users.ts remove`.
