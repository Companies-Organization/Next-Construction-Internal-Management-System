# Live tests: clients and sites

Against the owner's running app. Take a backup first (`.claude/scripts/live/db-backup.sh`)
for anything that records money. Sign in as `live.admin`. Prefix test records `ZZTEST`.

1. Clients → New `ZZTEST` company client → number `CLI-....`.
2. Sites → New for that client, contract value 1,000,000 → number `SITE-....`.
3. Payment plan: 30 % + 30 % + 30 % → error "must add up to 100%". Fix to 30/30/40 → saved, amounts 300,000 / 300,000 / 400,000.
4. Record a payment of 350,000 against stage 1 → error (only 300,000 left on that stage).
5. Record 300,000 against stage 1 → receipt `RCPT-.....`; the site shows received 300,000, outstanding 700,000.
6. Try to lower the contract value to 200,000 → refused (already paid 300,000).
7. Try to change the client → refused (payments exist).
8. Void the payment → outstanding back to 1,000,000.
9. Set a budget of 100 and check the costs card shows NEAR/OVER as costs arrive (needs a delivery, see `suppliers`).
10. Dashboard loads; the test site appears under running sites while NOT_STARTED/IN_PROGRESS/ON_HOLD.
11. Clean up: the site can't be deleted (payment history), so set it CANCELLED, or restore the backup with the owner's OK.
