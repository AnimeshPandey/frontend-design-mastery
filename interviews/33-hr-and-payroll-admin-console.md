# Interview 33 · Design an HR and payroll admin console

> 45-minute frontend system design mock. Level: L6. Chapters: 120, 121, 122, 126.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Who administers, which identity provider, what support may see, imports, accessibility duties |
| Estimate | 5 | Employees per customer, joiners and leavers a month, import sizes, support tickets, screens |
| API and client model | 5 | Directory sync, sessions, audit events, import jobs, support grants |
| Component tree | 10 | Directory, person page, import wizard, bulk edit, audit viewer, support access panel |
| Deep dives | 15 | Leavers losing access, imports that can be undone, support access that is recorded |
| Wrap | 5 | Rollout, metrics, what is out of scope |

## Clarifying questions

1. Who uses the console? → HR and payroll admins at companies of 200 to 50,000 employees, plus managers for their own teams.
2. How do people sign in? → SSO through the customer's identity provider (Entra ID, Okta or Google), with SCIM provisioning.
3. How fast must a leaver lose access? → Within minutes of the identity provider disabling them, including open tabs.
4. What gets imported? → Salary changes, new joiners, cost-centre moves and bonus files, as CSV or XLSX, up to 50,000 rows.
5. Can an import be undone? → Yes, without losing edits made after it.
6. Can our support staff see customer data? → Only with a time-limited grant the customer approves, except a recorded break-glass path for payroll outages.
7. What must be audited? → Every read of salary data, every export, every change, and every support action, kept for 7 years.
8. Who are the customers' regulators and buyers? → public-sector buyers: EU bodies procure against EN 301 549 and US state and local governments must meet ADA Title II, so a conformance report is part of many sales. The European Accessibility Act covers listed consumer products and services, not an employer's HR tools.
9. Do we need to support screen readers and keyboard-only use? → Yes, on every screen, including the import wizard and the data grid.

## Client-cost estimate

- **Directory:** 2 million employees across customers; about 3% join, move or leave each month.
- **Sessions:** about 40,000 admin sessions a day, many left open all day in a tab.
- **Imports:** 6,000 files a month, median 2,000 rows, largest 50,000.
- **Bulk edits:** select-all actions over filters matching up to 12,000 people.
- **Support:** 1,500 tickets a week, 5% marked urgent.
- **Screens:** 180 screens built by 12 teams; a release every two weeks.

## API and client model

- `POST /scim/v2/Users` and `PATCH /scim/v2/Users/{id}` receive provisioning from the identity provider; `active: false` revokes sessions and tokens.
- `GET /events` streams session-revoked and permission-changed events to open tabs.
- `POST /imports` takes a file hash and returns a job; `POST /imports/{id}/batches/{n}` writes a batch with an idempotency key.
- `POST /bulk-actions` takes a filter and returns the matching ids fixed at confirmation, then runs as a job.
- `GET /audit?actor=&target=&from=` returns signed, chained audit records; `POST /support-grants` asks the customer for scoped access.
- Client state: the signed-in admin and their permissions, directory pages, the import job and its preview, selection by filter or by ids, and open support grants.

## Component tree

```text
ConsoleShell (tenant, session events, accessibility settings)
  DirectoryGrid (virtualized, keyboard grid, filters, select all matching)
  PersonPage (employment, pay history, access, audit tab)
  ImportWizard (worker preview, mapping, errors, keyed batches, undo plan)
  BulkActionDialog (filter, count fixed at confirmation, job progress)
  AuditViewer (search, chain status, export built on the server)
  SupportAccessPanel (pending grants, scope, expiry, break-glass alerts)
```

## Deep dives

- [120 SSO, SCIM and deprovisioning](../chapters/part-24/120-sso-scim-and-deprovisioning/): with SSO alone a leaver kept access for a median 609 minutes and 385 per 1,000 still had it after a day; revoking sessions on deactivation and pushing a session-revoked event took leavers with access after an hour to 0, and tabs still showing data from 431 to 0; revoking tokens took working credentials 30 days later from 282 to 0. So `active: false` revokes sessions, tokens and grants at once, every open tab listens for the event, and integrations run on service accounts.
- [122 bulk imports and operations](../chapters/part-24/122-bulk-imports-and-operations/): row-by-row imports created 2,492 duplicate rows per import while keyed batches created none; a worker preview showed every error in 3 s against 150 s and 48,998 rows already written; select all that sent the current page missed 11,909 of 12,000 rows; restoring old values from a change log lost 7,755 later edits while skipping edited rows lost none. So imports preview in a worker, write in keyed batches, fix ids at confirmation, and undo from a change log that skips and lists rows edited since.
- [121 audit logs and support access](../chapters/part-24/121-audit-logs-and-support-access/): browser-sent audit events missed 758 reads and accepted 44 forged ones; a shared admin login put 22,763 actions per 1,000 tickets under the wrong name; scoped grants made the median ticket wait 120 minutes until break-glass took urgent tickets waiting over 30 to 0; an hourly signed digest left 1 tampering insider in 1,000 undetected. So audit records come from the server, exports are built there, support works under its own name on approved grants, and the chain is checked against an off-site digest.
- [126 accessibility compliance at scale](../chapters/part-24/126-accessibility-compliance-at-scale/): a yearly audit alone let issues live 228.2 days on average, and automated rules, shared components and a manual pass on changed flows cut that to 2.8; a report regenerated with a manual checklist each release carried 14 days of false claims a year against 3,175 for one written once. So the grid, dialogs and wizard come from the shared component library, and the conformance report is generated from test evidence each release.

## Accessibility and security

The directory grid follows the grid pattern: arrow keys move between cells, the selection count is announced, and "select all matching" says how many people it will change before confirming. The import wizard reports errors as a list linked to rows, not only as red cells. Salary values are never sent to browser telemetry, and audit records never include session ids or tokens. Support staff see a banner with the grant's scope and expiry on every page, and every action they take is recorded under their own name on behalf of the customer.

## Wrap

Tie access to the identity provider with SCIM and push revocation to open tabs; run imports and bulk actions as keyed, server-side jobs with a preview and a safe undo; record every sensitive action on the server in a signed chain; give support scoped, approved access with break-glass; and build every screen from accessible shared components with a report generated from evidence. Watch time from deactivation to lost access, duplicate rows, undo conflicts, support wait times, chain verification failures and accessibility issues live past 30 days.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Builds the import wizard with a worker preview and a clear error list.
- **Senior:** Implements select all matching with the count fixed at confirmation.
- **Senior:** Makes the directory grid keyboard and screen reader accessible.
- **Staff:** Designs revocation from SCIM through sessions, tokens and open tabs.
- **Staff:** Designs the change log and the undo that skips rows edited since.
- **Staff:** Designs support grants, break-glass alerts and the audit chain with digests.
- **Principal:** Sets the deprovisioning promise with customers' security teams and writes it into contracts.
- **Principal:** Decides what support may ever see, and who approves break-glass.
- **Principal:** Owns the accessibility program across 12 teams and the conformance report buyers rely on.

## Red flags

- Relying on session expiry to remove leavers
- Audit events sent from the browser
- Imports written row by row from the page
- Select all that means "this page"
- Undo by restoring last night's backup
- Support staff signing in as the customer
- An accessibility report nobody can trace to a test

## Follow-ups

1. How would you handle an employee who is rehired a week after leaving?
2. What does the console do when the identity provider is down?
3. How would you let a customer approve support access from their own ticketing tool?
4. How do you undo a bulk action that triggered payroll calculations?
5. What would you show in the audit viewer when the chain fails verification?
6. How would you migrate 180 screens to the shared component library without freezing feature work?
