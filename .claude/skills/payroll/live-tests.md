# Live tests: payroll

**Back up first**: `.claude/scripts/live/db-backup.sh`. Against the owner's running app, as
`live.admin`. Use a `ZZTEST` DAILY_WAGE employee with pay rate 3,000, assigned to a `ZZTEST` site.

1. Mark 2 PRESENT days (one with 1 h OT) and 1 HALF_DAY.
2. Give an advance of 2,000 → `ADV-.....`.
3. Payroll → New pay run over those days → line: 2.5 days × 3,000 = 7,500 + OT (3,000 / 8 × 1.5 = 562.50) = 8,062.50 gross; advance 2,000; net 6,062.50.
4. Try a second pay run overlapping one of the days for the same employee → "already paid ... in PR-....".
5. Try a range of 63 days → refused.
6. Record a payment of 7,000 → "more than is owed". Pay 3,000 → PARTLY_PAID; then pay the rest → PAID.
7. Try to cancel the pay run → "has 2 payments. Void them first".
8. Void both payments, cancel the run → attendance unlocks; the advance is open again; wages owed drops.
9. Check the site's labour cost before and after (estimate vs pay run).
10. Restore the backup (ask the owner) or remove the test data.
