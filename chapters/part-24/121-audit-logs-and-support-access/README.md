# 121 · Audit Logs and Support Access

> Level: L6 · Part 24 · Builds on: 52, 96, 109

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/121-audit-logs-and-support-access/).
<!-- casebook:end -->

## The problem

A bank's security team asks its SaaS vendor a simple question during an investigation: who downloaded the full customer list on 3 March? The vendor's audit log shows nothing. The download was a CSV built in the browser from rows the grid had already loaded, so the server never saw an export. The same week, the bank finds that a change to its payment settings was recorded under its own admin's name. A vendor support engineer had used "log in as" to reproduce a bug and saved the form by mistake.

Enterprise customers buy audit logs to answer who did what, when, and on whose behalf, and they ask how the vendor's own staff reach their data. Both answers are mostly designed in the frontend and the API boundary: where events are recorded, what an export is, how a support session is started and shown, and how the log resists the people who can write to it.

## How it works

![Diagram: support engineer, then scoped grant, then audit chain](diagram.svg)

**Where audit events come from.** `record` follows 100,000 user actions: 70% reads, 20% writes and 10% exports, 60% of the exports built in the browser.

- **The browser sends audit events**, the way it sends analytics: 758 reads and 108 exports per 10,000 actions never arrive, lost to blockers and tabs closed before the request went out, and 44 events a user edited before sending are accepted as true. Anything the browser reports can be forged.
- **The server logs writes**: nothing is forged, but every read and every export is missing (7009 and 996).
- **The server logs every API call, reads included**: reads are complete, and 595 exports are still missing, all built in the browser from data that was already on screen.
- **The same, with exports built on the server**: the browser asks the server for the file, and nothing is missing. The server can also limit rows, add a watermark and record which filters produced the file.

Record the actor, the person they acted for, the action, the target, the time, and the request's origin, and leave out what OWASP's logging guidance says should usually not be recorded directly: session ids, access tokens, passwords, keys and connection strings. For reads, record which records were returned, not their contents.

**How support gets in.** `support` follows 1,000 tickets that need a customer's data. Each takes 5 to 40 actions; 5% are urgent; on 3% the engineer browses records the ticket does not need.

- **A shared admin login**: all 22,763 actions per 1,000 tickets are recorded under no one's name, and curious engineers read 4,530 records outside their tickets, because the account reaches everything.
- **"Log in as" the customer's user**: the same actions are recorded under the customer's name, and engineers read 1,811 records outside the ticket, everything that user could see.
- **Scoped access for 4 hours that a customer admin approves**, recorded as the engineer acting for the customer (the `act` claim from token exchange, chapter 109): no misattributed actions and no reads outside the ticket. The median ticket now waits 120 minutes for approval, and 56 urgent tickets per 1,000 wait more than 30.
- **The same, plus break-glass for urgent tickets**: access at once with a written reason, an alert to the customer and a review afterwards. No urgent ticket waits.

Large cloud vendors handle their own staff the same way. Microsoft's Customer Lockbox lets Microsoft engineers reach customer content only after a customer approver accepts the request; an unanswered request expires after 12 hours and approved access lasts at most 4. Google's Access Approval asks a customer administrator first, and lets some requests through automatically during time-sensitive outages, logged as auto-approved, which is a break-glass path. Google's Access Transparency then logs what its staff did, with the reason.

The customer should see all of it in the product: a request in the admin console that names the engineer, the ticket, the resources and the duration; a banner across the app while a grant is active, with a button to end it; and audit entries that read "Sam (Support) for Ana" rather than "Ana".

**How the log resists the people who can write to it.** `protect` follows 1,000 insiders who edit or delete audit records to hide what they did. Half hold database admin rights.

- **Rows in the app database**: all 1,000 go unnoticed.
- **Append-only storage, where the app's role cannot `UPDATE` or `DELETE`**: 488 attempts are blocked, and the 512 database admins are still unseen.
- **A hash chain checked every night**, where each record carries the hash of the one before: 307 are caught, the ones who edited a row without recomputing the hashes after it. The 205 who recomputed the chain pass every check.
- **A signed digest of the chain's head copied to separate storage every hour**: 1 goes undetected, an insider who tampered before the next digest was taken.

AWS CloudTrail works this way: every hour it delivers a digest file with SHA-256 hashes of the log files, signed with RSA, and each digest carries the signature of the one before. Validation then reports each file as modified, deleted or unchanged, but only when someone runs it. Certificate Transparency (RFC 9162) takes the same idea further with Merkle trees and proofs that one checkpoint extends another.

## The code

- [`actions`, `RECORD`, `record`](audit-logs-and-support-access.ts): where audit events come from
- [`tickets`, `SUPPORT`, `support`](audit-logs-and-support-access.ts): how support gets in
- [`tampers`, `PROTECT`, `protect`](audit-logs-and-support-access.ts): how the log is protected

## Run it

```bash
npx tsx chapters/part-24/121-audit-logs-and-support-access/demo.ts
npx vitest run 121-audit-logs-and-support-access
```

<!-- demo-output:start -->
```text
MODEL: the audit log of a B2B app whose enterprise customers ask who did what, including the vendor's own support staff
[1/3] 100,000 user actions: 70% reads, 20% writes, 10% exports (60% built in the browser); 11% of browser-sent events never arrive
where audit events come from                    reads missing, per 10,000 actions  exports missing  forged events accepted
----------------------------------------------  ---------------------------------  ---------------  ----------------------
the browser sends audit events                  758                                108              44
the server logs writes                          7009                               996              0
the server logs every API call, reads included  0                                  595              0
the same, with exports built on the server      0                                  0                0
[2/3] 1,000 support tickets that need the customer's data; 5% urgent; on 3% the engineer browses records the ticket does not need
how support gets in                                                            actions not under the engineer's name, per 1,000 tickets  records read outside the ticket  median minutes waiting for access  urgent tickets waiting over 30 min
-----------------------------------------------------------------------------  --------------------------------------------------------  -------------------------------  ---------------------------------  ----------------------------------
a shared admin login                                                           22763                                                     4530                             0                                  0
log in as the customer's user                                                  22763                                                     1811                             0                                  0
scoped, 4 h access the customer approves, recorded as support acting for them  0                                                         0                                120                                56
the same, plus break-glass for urgent tickets: at once, alerted, reviewed      0                                                         0                                114                                0
[3/3] 1,000 insiders who edit or delete audit records to hide what they did; half hold database admin rights
how the log is protected                                      attempts blocked  detected  undetected
------------------------------------------------------------  ----------------  --------  ----------
rows in the app database                                      0                 0         1000
append-only: the app's role cannot UPDATE or DELETE           488               0         512
plus a hash chain checked every night                         488               307       205
plus a signed digest of the chain copied off-site every hour  488               511       1

RESULT: browser-sent audit events missed 758 reads and 108 exports per 10,000 actions and accepted 44 forged ones; logging every API call on the server still missed 595 exports built in the browser, and building exports on the server missed 0
        a shared admin login and logging in as the customer put 22763 actions per 1,000 tickets under the wrong name, and let engineers read 4530 and 1811 records outside the ticket; scoped access the customer approves fixed both but made the median ticket wait 120 minutes and 56 urgent tickets wait over 30, and break-glass brought that to 0
        with plain rows 1000 of 1,000 tampering insiders went unnoticed; append-only storage blocked 488 but left 512 database admins unseen; a hash chain caught the 307 who did not recompute it, and an hourly signed digest kept off-site left 1 undetected
```
<!-- demo-output:end -->

## Trade-offs

Server-side read logging is heavy: a grid page that returns 200 rows writes 200 references, so logs are batched, compressed and kept in cheaper storage than the product's database. Building exports on the server takes a job queue and a download step that a browser CSV did not need. Approval for support access slows every ticket, and break-glass undoes the protection unless every use alerts the customer and is reviewed; keep a count of break-glass uses per engineer and treat a rising one as a finding. Impersonation is sometimes the only way to reproduce a bug; if you keep it, the session must carry both identities and block password, payment and export actions while it lasts. Signed digests add keys to manage, and chains and digests detect tampering only when someone runs the verification; streaming events to the customer's own system as they happen is often the stronger control, since the vendor cannot edit those copies.

**Model limits:** browser losses and forgeries are independent of the action; curious engineers read everything they can reach; customer approval takes 5 to 240 minutes; insiders either recompute the whole chain or none of it; a digest catches any change made after it was taken, and its signing keys are assumed safe; detection assumes someone verifies the log; the model does not count what break-glass engineers read.

## How it's done in production

- [AWS CloudTrail log file integrity validation](https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-log-file-validation-intro.html): hourly signed digests, each chained to the one before
- [Microsoft Customer Lockbox](https://learn.microsoft.com/en-us/purview/customer-lockbox-requests): customer approval before Microsoft staff reach content, with request and access time limits
- [Google Access Approval](https://docs.cloud.google.com/assured-workloads/access-approval/docs/overview) and [Access Transparency](https://docs.cloud.google.com/assured-workloads/access-transparency/docs/overview): approving and logging access by the vendor's staff
- [Microsoft Entra emergency access accounts](https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/security-emergency-access): two or more break-glass accounts, passkeys, and an alert for every use
- [OWASP Logging Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html): what to record, what to leave out, and tamper detection
- [GitHub organization audit log](https://docs.github.com/en/organizations/keeping-your-organization-secure/managing-security-settings-for-your-organization/reviewing-the-audit-log-for-your-organization): an audit log customers search and query
- [RFC 8693](https://www.rfc-editor.org/rfc/rfc8693.html): the `act` claim for one party acting for another
- [RFC 9162](https://www.rfc-editor.org/rfc/rfc9162.html): Certificate Transparency 2.0, a public tamper-evident log

## Interview angle

1. Should audit events be recorded in the browser or on the server? *Hint:* On the server: browser-sent events lost 758 reads per 10,000 actions and accepted 44 forged ones. *Follow-up:* Is there anything only the browser can see that belongs in an audit log?
2. Why did logging every API call still miss exports? *Hint:* 595 exports per 10,000 actions were built in the browser from rows already loaded. *Follow-up:* How would you make exports a server action without making them slow?
3. What goes wrong when support can "log in as" a customer? *Hint:* Every action is recorded under the customer's name: 22,763 per 1,000 tickets. *Follow-up:* If you must keep impersonation, what would you block during it?
4. How would you design support access that the customer approves? *Hint:* A grant scoped to the ticket, time-boxed, approved by a customer admin, recorded as the engineer acting for the customer. *Follow-up:* What does the customer see while the grant is active?
5. What happens to urgent tickets when access needs approval? *Hint:* 56 per 1,000 waited over 30 minutes; break-glass with an alert and a review brought that to 0. *Follow-up:* How do you stop break-glass from becoming the normal path?
6. How do you make an audit log tamper-evident? *Hint:* A hash chain catches naive edits; a signed checkpoint kept elsewhere also catches someone who recomputes it: 205 against 1 undetected. *Follow-up:* How often would you publish checkpoints, and where?
7. What should never go into an audit event? *Hint:* Session ids, access tokens, passwords and keys; record which records were read, not their contents. *Follow-up:* How do you handle a request to delete a person's data from the audit log?
8. How would a customer's security team use your audit log? *Hint:* Search by actor, target and time, export through the server, or stream events to their own system. *Follow-up:* What retention would you offer, and why?

## Red flags

- Audit events sent from the browser
- Exports built in the browser with no server record
- A shared support or admin account
- "Log in as" that records the customer as the actor
- Standing support access with no expiry
- Break-glass with no alert or review
- Audit rows the app's own database role can update or delete

## Challenges

1. **`chainAudit`**: turn events `{ at, actor, onBehalfOf?, action, target }` into records with `seq` (from 1), `prev` (the previous record's hash, `""` for the first) and `hash`, where `hash` is the given hash function applied to `JSON.stringify([seq, prev, at, actor, onBehalfOf ?? null, action, target])`. Then write **`verifyAudit(records, hash, checkpoint?)`**: check each record in order and return the first problem as `{ ok: false, seq, reason }` with `"sequence gap"`, `"broken link"` or `"hash mismatch"`. With a checkpoint `{ seq, hash }`, report `"missing records"` when the log is shorter and `"checkpoint mismatch"` when that record's hash differs. Otherwise return `{ ok: true, head: { seq, hash } }`.
2. **`checkSupportAccess`**: given a request `{ engineer, tenant, resource, action }`, grants and the time, allow the request through the first grant for that engineer and tenant that passes every check, returning `{ allow: true, grant, alert }` where `alert` is true for a break-glass grant. Checks, in order: `"not yet"`, `"expired"` (at or after `end`), `"revoked"`, `"not approved"` (no `approvedBy` and no non-blank `breakGlass` reason), `"out of scope"` (no exact match and no `prefix/*` pattern that matches a longer path; a path with a `.` or `..` segment never matches), and `"action not allowed"`. When no grant allows, return the reason from the grant that got furthest through the checks, or `"no grant"`.

```bash
npx vitest run --config vitest.challenges.config.ts 121-audit-logs-and-support-access
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-24/121-audit-logs-and-support-access).

## Go further

- [Chapter 52](../../part-14/52-frontend-observability/) (frontend observability): telemetry the browser sends, and why it is lossy
- [Chapter 96](../../part-21/96-authorization-in-the-ui/) (authorization in the UI): checks the server must repeat
- [Chapter 109](../../part-22/109-delegated-authority-for-agents/) (delegated authority for agents): the `act` claim and approvals for agents
- [Chapter 120](../120-sso-scim-and-deprovisioning/) (SSO, SCIM and deprovisioning): ending a person's access when they leave
- [Chapter 122](../122-bulk-imports-and-operations/) (bulk imports and operations): logging and undoing changes made a thousand rows at a time
