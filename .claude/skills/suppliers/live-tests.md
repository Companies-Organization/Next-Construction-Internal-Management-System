# Live tests: suppliers

**Back up first**: `.claude/scripts/live/db-backup.sh`. Against the owner's running app, as
`live.admin`. Prefix test records `ZZTEST`.

1. Suppliers → New `ZZTEST` supplier → `SUP-...`. A second one with the same name and city → duplicate error.
2. Add a driver.
3. Record a delivery to a labour-only site → refused with the contract type named.
4. Record a delivery to a materials site: 10 bags cement × 2,500 + transport 3,000 → total 28,000, `DEL-.....`.
5. Record a second delivery of 10,000. Reuse the first bill number → "already recorded".
6. Pay 30,000 → the split fills the older bill (28,000) then 2,000 on the newer one.
7. Pay 9,000 → more than the 8,000 left → blocked.
8. Try to void the first delivery → "Payments are linked. Void them first".
9. Void the payment → both bills back to UNPAID; then the delivery can be voided.
10. The site's costs card shows materials and transport; dashboard "owed to suppliers" matches.
11. Restore the backup (ask the owner) or void and deactivate the test data.
