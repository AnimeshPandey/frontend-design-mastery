# 143 · Authorization in Sync Engines

> Level: L6 · Part 26 · Builds on: 96, 99, 120

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/143-authorization-in-sync-engines/).
<!-- casebook:end -->

## The problem

A sync engine (chapter 99) copies server rows into a database on every device, so the app reads locally and works offline. That moves the read boundary. With a normal API, the server decides on every request what a user may see. With sync, whatever reached the device stays readable by anyone holding the device, until something deletes it. Hiding rows in the UI (chapter 96) does nothing for data already on the disk.

In the demo, a project tool with 200 people, 40 projects and 60,000 rows syncs the whole workspace and hides rows in the UI. Each device holds 55360.7 rows on an average day that its user may not read. This chapter moves the read rule to the server, then follows what happens when access ends: a person moves project, leaves the company or loses a laptop, and edits made offline arrive after their author lost access.

## How it works

![Diagram: server-side filters, then removals, then device lease](diagram.svg)

`workspace` builds 200 people, each starting in 3 of 40 projects and moving to a new one about twice a year. Devices go offline for a few days now and then, and the app is reinstalled about twice a year. `exposure` asks what reaches the device. Syncing the whole workspace put 59933 rows on every device. Filtering on the server when a client subscribes cut that to 5464, but rows from projects a person left stayed until the next reinstall: 891.6 rows a day the user may not read, for up to 359 days. Sending removals when access changes cut it to 30.3, except that the local search index only rebuilt weekly and kept the removed rows' text. Removals that also purge the search index and file cache left 1.9, from devices that were offline when access ended; the longest stayed 23 days.

`exits` follows 300 leavers and 60 lost devices. With nothing in place, data stayed readable for 26666 device-days after access ended. Deleting local data on logout cut that to 18449, because most leavers never log out and a lost device never does. Deleting it when the server refuses the next sync cut it to 7466, but 48 devices were still readable after a week: hostile leavers and finders who never let the app reach the server. Encrypting the local store under a key the app must renew every 7 days capped every device at 7 days: 456 device-days. The price is honest people offline longer than the lease: 1010 staff days without their data a year for a 7-day lease, and 17575 for a 1-day lease, which only cut exposure to 137.

`staleEdits` finds edits queued offline across a loss of access, and `writes` adds 400 writes forged by a removed member with a modified client. Applying every write the client sends let 1226 writes from people without access through, 400 of them forged. Checking permission at the time the client says it wrote still applied all 400 forged writes, because a client can claim any time. Re-checking current permission on the server stopped all of them; rolling the rejected writes back lost 826 honest edits, while keeping them as drafts lost none and left 826 for people to copy elsewhere or send for approval.

## The code

- [`workspace`, `SYNC`, `removedAt`, `exposure`](authorization-in-sync-engines.ts): rows on a device that its user may not read
- [`exits`, `REVOKE`, `readableDays`, `lockedOut`, `revoke`](authorization-in-sync-engines.ts): readable data after access ends, and the lease's cost offline
- [`staleEdits`, `WRITES`, `writes`](authorization-in-sync-engines.ts): writes applied without access, edits lost, drafts left

## Run it

```bash
npx tsx chapters/part-26/143-authorization-in-sync-engines/demo.ts
npx vitest run 143-authorization-in-sync-engines
```

<!-- demo-output:start -->
```text
MODEL: a project tool with a local database on every device: 200 people, 40 projects, 60,000 rows, one year
[1/3] Read rules: rows on a device that its user may not read
what reaches the device                                                     rows per device its user may not read (average day)  rows synced per device  longest a left project stayed (days)
--------------------------------------------------------------------------  ---------------------------------------------------  ----------------------  ------------------------------------
sync the whole workspace, hide rows in the UI                               55360.7                                              59933                   365
filter on the server when a client subscribes, keep what was synced         891.6                                                5464                    359
filter on the server and send removals, but the search index keeps entries  30.3                                                 4603                    24
send removals that also purge the search index and file cache               1.9                                                  4574                    23
[2/3] Revocation: 300 leavers and 60 lost devices in a company of 2,000
revocation                                                  device-days readable after access ended  devices readable after a week  staff days offline without their data
----------------------------------------------------------  ---------------------------------------  -----------------------------  -------------------------------------
nothing: data stays until the device is wiped               26666                                    260                            0
delete local data on logout                                 18449                                    168                            0
plus delete it when the server refuses the next sync        7466                                     48                             0
plus a 7-day lease on the key to the encrypted local store  456                                      0                              1010
plus a 1-day lease                                          137                                      0                              17575
[3/3] Writes: edits queued offline across a loss of access, plus 400 forged writes from a removed member
server rule                                                        writes applied without access  of them forged  honest edits lost  edits left as drafts
-----------------------------------------------------------------  -----------------------------  --------------  -----------------  --------------------
apply every write the client sends                                 1226                           400             0                  0
check permission at the time the client says it wrote              652                            400             574                0
check permission now, roll rejected writes back on the device      0                              0               826                0
check permission now, keep rejected writes as drafts for the user  0                              0               0                  826

RESULT: syncing the whole workspace left 55360.7 rows a day on each device that its user may not read; filtering at subscribe time 891.6, kept for up to 359 days; removals with a stale search index 30.3; removals that purge every local copy 1.9, the longest 23 days on a device that was offline
        doing nothing left 26666 device-days of readable data after access ended; deleting on logout 18449; deleting when the server refuses the next sync 7466, with 48 devices still readable after a week; a 7-day key lease 456 for 1010 staff days offline without data; a 1-day lease 137 for 17575
        trusting the client applied 1226 writes from people without access, 400 forged; checking the client's claimed time still applied 400 forged writes; re-checking now and rolling back lost 826 honest edits; keeping them as drafts lost none and left 826 to resolve
```
<!-- demo-output:end -->

## Trade-offs

Server-side read rules make the sync engine the authorization layer, so they need the same review and tests as an API. Partial sync also changes the product: search, counts and offline views now cover only the rows the user may read, which is correct but surprises teams that built against the whole workspace. Removals must reach every local copy of a row: the database, the search index, cached files and thumbnails, and any state the UI persisted.

Deleting on a refused sync is cheap and catches most leavers, but it depends on the device reaching the server. A key lease is the only one of these controls that works on a device that never comes back, and its length is a product decision: short leases protect lost devices and lock out people on long trips. Pair a lease with device-level encryption and remote wipe from device management rather than replacing them. Writes must be re-checked on the server against current permissions, never against the client's check or its clock, and rejected writes should come back to the person as something they can keep, which needs UI for it (chapter 33).

**Model limits:** project sizes, moves, offline spells, reinstalls, the weekly index rebuild, leaver and finder behavior, wipe times and edit rates are assumptions; access ends at the start of a day and removals apply on the device's next online day; a lease counts from the day access ended and nobody copies the key before it lapses; forged writes are all back-dated.

## How it's done in production

- [PowerSync: Sync Streams](https://docs.powersync.com/sync/streams/overview): a stream creates one bucket per value of its filter, such as each user ID from `auth.user_id()`, and the buckets a client receives follow its subscriptions and parameters
- [Electric: auth guide](https://electric.ax/docs/sync/guides/auth): proxy and gatekeeper patterns for authorizing shapes, and the `Vary` header so caches never serve one user's shapes to another
- [Zero: authentication](https://zero.rocicorp.dev/docs/auth): read permissions as filters on the server, and the warning that synced data stays on the device after logout unless the app deletes it

## Interview angle

1. Why is hiding rows in the UI not enough with a sync engine? *Hint:* The rows are already in the local database; syncing everything left 55360.7 rows a day per device that its user may not read. *Follow-up:* What changes compared with an API that filters per request?
2. Where should a sync engine's read rules run? *Hint:* On the server, when it decides which rows a client receives, keyed by the authenticated user. *Follow-up:* How would you test those rules?
3. What happens when a person leaves a project? *Hint:* Filtering only at subscribe time kept the rows until the next reinstall, 891.6 rows a day and up to 359 days; removals that purge every copy cut it to 1.9. *Follow-up:* Which local copies besides the database must the removal reach?
4. How do you revoke data on a device that never comes back online? *Hint:* Encrypt the local store under a key the app must renew; a 7-day lease capped every device at 7 days, 456 device-days in total. *Follow-up:* How long should the lease be?
5. What does a short lease cost? *Hint:* Honest people offline longer than the lease are locked out of their data: 1010 staff days a year at 7 days, 17575 at 1 day. *Follow-up:* How would you let a person extend it before a trip?
6. Why can't the server check a write against the time the client says it wrote? *Hint:* A client can claim any time: all 400 forged writes were applied. *Follow-up:* What can the client's timestamp still be used for?
7. A write made offline is rejected when it syncs. What should the person see? *Hint:* Rolling back lost 826 honest edits; keeping them as drafts lost none and left 826 to resolve. *Follow-up:* Who can approve a draft?
8. Why does a sync proxy need a `Vary` header? *Hint:* So a browser or CDN cache never serves one user's synced data to another after logout or a change of account. *Follow-up:* What else must be cleared on logout?

## Red flags

- Syncing the whole workspace and filtering in the UI
- Read rules evaluated once at subscribe time and never re-evaluated
- Removals that clear the table but leave the search index or file cache
- Logout as the only way local data is ever deleted
- Server accepting client writes because the client checked permissions
- Rejected offline edits silently rolled back

## Challenges

1. **`compileRule`**: turn a rule made of `{ field, eq }`, `{ field, in }`, `{ all: [...] }` and `{ any: [...] }` into a row filter; values starting with `$` come from the context, and an unknown one throws an error naming it; `in` throws an error mentioning "array" when its value is not a list; an empty `any` matches nothing and an empty `all` matches everything.
2. **`replay`**: apply a client's queued writes in order on the server: a write whose id was applied before, in an earlier batch or earlier in this one, is a duplicate; a write to a project the user cannot write now is rejected, and so is every later write to the same row in the batch; other writes are applied and their ids recorded.

```bash
npx vitest run --config vitest.challenges.config.ts 143-authorization-in-sync-engines
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-26/143-authorization-in-sync-engines).

## Go further

- [Chapter 33](../../part-08/33-offline-sync-conflicts/) (offline sync conflicts): the outbox and conflict UI rejected writes need
- [Chapter 96](../../part-21/96-authorization-in-the-ui/) (authorization in the UI): why UI checks are for experience, not security
- [Chapter 99](../../part-21/99-sync-engines-and-client-databases/) (sync engines and client databases): the engine this chapter secures
- [Chapter 120](../../part-24/120-sso-scim-and-deprovisioning/) (SSO, SCIM and deprovisioning): the events that end access
- [Chapter 125](../../part-24/125-end-to-end-encryption-in-web-apps/) (end-to-end encryption in web apps): keys on devices, and what revoking them means
