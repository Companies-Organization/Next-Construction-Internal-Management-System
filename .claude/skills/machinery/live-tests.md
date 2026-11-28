# Live tests: machinery

Against the owner's running app. Sign in as `live.admin`. Prefix test records `ZZTEST`.

1. Machines → New `ZZTEST` machine with no meter → number `MCH-....`, location STORE, WORKING.
2. Move it to an open site → location shows the site; history shows the move.
3. Move it again with a date before the last move → error on the date.
4. Add maintenance with a meter reading → error (no meter).
5. Add a REPAIR with cost 5,000 dated today → the site's costs card shows repairs 5,000.
6. Change status WORKING → MISSING → LOST. Then try to move it → refused (not in service). Status menu offers nothing more.
7. Complete the site while a machine is on it → the form warns, saving works; the machine shows
   "Waiting to return" (list, machine page, site page, dashboard line). Moving another machine
   into the finished site is refused; moving the waiting one to the store clears the mark.
8. Clean up: delete the `ZZTEST` machines if allowed, else restore the backup with the owner's OK.
