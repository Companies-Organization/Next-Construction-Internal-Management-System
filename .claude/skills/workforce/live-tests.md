# Live tests: workforce

Against the owner's running app. Sign in as `live.admin`. Use a `ZZTEST` site and employee.

1. Assign the employee to the site from today, open end.
2. Assign the same employee to another site overlapping today → error "overlap".
3. Attendance → the site → today: mark PRESENT 08:00–18:00 → 1 hour OT shown. Save → the month grid updates without a reload.
4. Mark HALF_DAY → times default to 08:00–12:00, no OT.
5. Try to mark the employee at a second site the same day → "Already marked at another site".
6. Try a date before the assignment start → "Not assigned to this site on this date".
7. Create a pay run covering today (see `payroll`) → the day shows the paid lock and can't be edited.
8. Cancel the pay run → the day is editable again.
9. Clean up: remove attendance and the assignment.
