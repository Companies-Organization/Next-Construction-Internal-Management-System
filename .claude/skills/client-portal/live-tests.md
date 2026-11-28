# Live tests: client portal

Backup first (`.claude/scripts/live/db-backup.sh`). Use a test client; remove test data after.

1. Admin: client page, "Client portal access", Create sign-in. Username and password show once
   with Copy and Print. Close it and reload: the password is not shown again.
2. Sign in as the client: you must set a new password, then you land on `/portal`.
3. As the client open `/dashboard`, `/clients`, `/sites/<id>`: no staff page. Another client's
   `/portal/sites/<id>`: "Project not found".
4. Client: open a site, "I have paid", upload a slip, send. The admin sees it under
   Payment requests and on the dashboard. Approve: a receipt number appears; the client sees it
   under Receipts and the request as Approved.
5. Client sends a second request for more than is outstanding: refused when sending. Send two
   that each fit, approve one; approving the second is refused and it stays Waiting.
6. Reject one with a reason: the client sees the reason and can send a new request.
7. Client opens their own slip link: shown. Another file id (`/api/files/<other id>`): 404.
8. Admin: "New password" shows a new one once and signs the client out. "Disable": the client is
   signed out on the next request and cannot sign in.
9. Void the payment from the site: the portal shows the receipt as Cancelled.

## Phase 2: work plan, daily progress, supervisor

Run the migrations on dev first (owner, after a backup). Needs a Site Supervisor user linked to an
employee (Users, role Site Supervisor, "Employee") who is the supervisor of a test site, and a
second supervisor on another site.

10. Admin: site, tab "Work plan", add tasks (one one-day task, one spanning two weeks, one for
    today, one for tomorrow). A task before the site start date is refused with the date named.
11. Admin: ticking a task shows who and when; "Undo" clears it. Edit and remove work.
12. Client: the site page shows "Yesterday, today and tomorrow" and the weeks (this week marked,
    earlier weeks folded). No names of staff anywhere.
13. Admin: site tab "Daily progress", add today. The labourer count starts from today's
    attendance (mark two present and one half day: it shows 3); change it. Add 2 photos.
    A second record for the same date is refused. A date in the future cannot be picked.
14. Client: the day shows the text, the number of labourers and the photos; the photo opens.
    Another client cannot open the photo link (404).
15. Supervisor signs in (must change password): lands on "My sites" with only their sites; the
    menu is "My sites" only. `/dashboard` goes to My sites; `/sites`, `/employees`, `/attendance`
    and `/api/files/<an NIC file id>` are refused or 404.
16. Supervisor: opens their site, ticks a task, adds the daily progress with photos, edits it.
    Cannot remove a day. Opening the other supervisor's site id gives "not found".
17. Admin unlinks the employee (or marks them as Left): the supervisor's My sites is empty on the
    next request and adding progress is refused.
