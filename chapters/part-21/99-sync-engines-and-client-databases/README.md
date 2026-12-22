# 99 · Sync Engines and Client Databases

> Level: L6 · Part 21 · Builds on: 33, 46, 57

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/99-sync-engines-and-client-databases/). Bug cases on this topic: [IndexedDB for Offline Read Models](https://frontendcasebook.com/indexeddb-offline-cache/).
<!-- casebook:end -->

## The problem

An issue tracker wants to feel instant: open any issue, filter any list, change a status, all without a spinner. Fetching on every navigation (chapter 46) cannot get there. So products such as Linear and Figma, and apps built on Replicache or Zero, keep a copy of the data on the device, apply each edit to it at once, and sync with the server in the background. A sync engine moves three hard problems into the browser:

- **Bootstrapping.** Downloading a whole 50,000-issue workspace, 20 MB in the model, takes 8.1 s on a 20 Mbit/s connection before the first screen.
- **Optimistic edits.** Applying your own edits at once, while other people's changes stream in, can show the wrong thing or lose work outright. A client that sends new values instead of operations overwrote someone else's edit 18 times in the model.
- **The local database.** Writing 50,000 rows one transaction at a time takes 76 s at the model's 1.5 ms per transaction.

## How it works

![Diagram](diagram.svg)

**Bootstrap what the first screen needs.** `boot` compares three strategies for 200 people who open the app, then make 49 navigations 8 s apart:

- **Downloading the whole workspace first** means 20.0 MB and 8.08 s before the first screen. After that nothing ever waits, and search and filters work offline, with 75.0 MB stored on the device.
- **Loading the first view first**, then the rest in the background at half the bandwidth, shows the first screen in 0.17 s (0.2 MB). On average 1.0 navigation waited for data the background download had not reached yet.
- **Query-driven sync** keeps only the rows that open and recent queries need, as Zero does with queries and ElectricSQL with shapes. It has the same first screen, downloads 8.3 MB and stores 14.9 MB. But 32.9 of 49 navigations waited for the network, 5.9 s in total, because every new view is a new query.

**Send operations, and rebase on the server's state.** `sync` runs 2,000 ticks. One person edits 10 busy issues (status, labels, estimate), others edit the same issues on the server, and the server confirms each of the person's edits 5 ticks after it is made:

- **Sending new values** (the field as you see it) lets the last write win on the server. When your view lacks someone's change, your write erases it: 18 overwrites and 21 estimate points lost. The screen was also out of step for 235 renders, because rows with pending edits ignored the server's updates.
- **Sending operations and replacing rows on each poke** loses nothing on the server ("add label ui" and "estimate +3" apply to whatever is there). But a poke that arrives before your edit is confirmed overwrites the edit on screen: your own edit vanished in 311 renders, then came back.
- **Sending operations and rebasing** was never out of step and never lost an edit. The client keeps the server's confirmed rows, replays its pending operations on top after every poke, and drops each operation once the server's last processed mutation id reaches it.

This is the model of Replicache and Zero: a mutator runs speculatively on the client, then the server's mutator of the same name runs authoritatively and its result wins. Chapter 57 covers the case with no authoritative server, where CRDTs merge instead.

**Batch writes to the local database.** `writeRows` writes 50,000 synced rows to IndexedDB at 1.5 ms per transaction and 0.02 ms per row:

- **One row per transaction** took 76.0 s.
- **Batches of 500** took 1.15 s and kept any read waiting behind a write to 11.5 ms.
- **One transaction for everything** took 1.00 s but blocked reads for a full second. A tab closed mid-sync must then redo all 50,000 rows. Batches redo only the unfinished one, if the sync cursor commits in the same transaction as each batch.

Browsers already commit with relaxed durability by default (Chrome since version 121); `strict` flushes to disk on each commit and costs more. SQLite compiled to WebAssembly, stored on the origin private file system, is the other option when the client needs SQL queries and joins.

## The code

- [`views`, `session`, `BOOTSTRAPS`, `boot`](sync-engines-and-client-databases.ts): three ways to bootstrap a 50,000-issue workspace
- [`Row`, `Op`, `apply`, `SYNCS`, `sync`](sync-engines-and-client-databases.ts): pending edits against server pokes
- [`writeRows`](sync-engines-and-client-databases.ts): IndexedDB batch size against read waits and redone rows

## Run it

```bash
npx tsx chapters/part-21/99-sync-engines-and-client-databases/demo.ts
npx vitest run 99-sync-engines-and-client-databases
```

<!-- demo-output:start -->
```text
MODEL: an issue tracker that keeps a local copy of the workspace, applies edits at once and syncs with the server
[1/3] Bootstrap: a 50,000-issue workspace, then 49 navigations 8 s apart, averaged over 200 people on 20 Mbit/s
strategy                                         downloaded before the first screen  first screen  navigations that waited  total waiting  downloaded in the session  stored on the device
-----------------------------------------------  ----------------------------------  ------------  -----------------------  -------------  -------------------------  --------------------
download the whole workspace first               20.0 MB                             8.08 s        0.0                      0.0 s          20.0 MB                    75.0 MB
load the first view, the rest in the background  0.2 MB                              0.17 s        1.0                      0.1 s          20.2 MB                    75.0 MB
sync only the rows open queries need             0.2 MB                              0.17 s        32.9                     5.9 s          8.3 MB                     14.9 MB
[2/3] Pending edits: one person edits 10 busy issues while others edit them too, 2,000 ticks, the server confirms after 5 ticks
strategy                                       renders out of step with the server plus your pending edits  renders where your own edit vanished  writes that overwrote someone else's edit  estimate points lost on the server
---------------------------------------------  -----------------------------------------------------------  ------------------------------------  -----------------------------------------  ----------------------------------
send new values, last write wins               235                                                          5                                     18                                         21
send operations, replace rows on each poke     313                                                          311                                   0                                          0
send operations, rebase pending on the server  0                                                            0                                     0                                          0
[3/3] Writing 50,000 synced rows to IndexedDB: 1.5 ms per transaction, 0.02 ms per row
rows per transaction  transactions  time to write  longest a read waits  rows redone if the tab closes mid-sync
--------------------  ------------  -------------  --------------------  --------------------------------------
1                     50000         76.00 s        1.5 ms                1
50                    1000          2.50 s         2.5 ms                50
500                   100           1.15 s         11.5 ms               500
5000                  10            1.01 s         101.5 ms              5000
50000                 1             1.00 s         1001.5 ms             50000

RESULT: downloading the whole workspace first shows the first screen after 8.1 s; loading the first view first, 0.17 s with 1.0 waits later; query-driven sync, the same first screen, 32.9 waits and 14.9 MB stored instead of 75.0 MB
        sending new values overwrote someone else's edit 18 times and lost 21 estimate points on the server; sending operations, never
        replacing rows on each poke made your own edit vanish in 311 renders; rebasing pending edits on the server's state, 0, and out of step in 0
        one row per transaction takes 76.0 s for 50000 rows; batches of 500, 1.15 s with reads waiting at most 11.5 ms; one transaction, 1.00 s but reads wait 1002 ms
```
<!-- demo-output:end -->
## Trade-offs

A local-first client makes every interaction instant and keeps working offline. The cost is a second database to migrate, a bootstrap to design, storage quotas to respect, and permissions enforced on the server for every synced row. A sync engine that sends a row the user may not see has leaked it, however the UI hides it (chapter 96). Full bootstrap suits workspaces that fit on the device. Query-driven sync suits large or permission-heavy data, at the cost of network waits on new views. Rebasing needs mutations as named operations that both sides can run, and a server that records the last mutation id it processed for each client. Schema changes now reach data already on devices, so the client database needs versioned migrations or a cheap re-bootstrap.

**Model limits:** fixed bandwidth and round trip, a background download that takes exactly half the bandwidth, views with no rows in common, a cache budget counted in rows, one editing client with everyone else writing straight to the server, pokes delivered as soon as the server changes, and IndexedDB costs that are flat per transaction and per row rather than measured.

## How it's done in production

- [Linear: rebuilding the delta sync read path](https://linear.app/now/rebuilding-delta-sync-read-path): a local database on every client, and catching up from a checkpoint as workspaces grow
- [Replicache: how it works](https://doc.replicache.dev/concepts/how-it-works): pending mutations, server pokes and rebasing on confirmed state
- [Zero: introduction](https://zero.rocicorp.dev/docs/introduction): query-driven sync into a client cache
- [ElectricSQL: shapes](https://electric-sql.com/docs/guides/shapes): syncing defined subsets of a Postgres database
- [Figma: how multiplayer works](https://www.figma.com/blog/how-figmas-multiplayer-technology-works/): a server-authoritative model with optimistic local edits
- [SQLite Wasm: persistent storage](https://sqlite.org/wasm/doc/trunk/persistence.md): SQLite on the origin private file system
- [MDN: IDBTransaction.durability](https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction/durability): trading commit cost against crash safety

## Interview angle

1. How would you bootstrap a 50,000-issue workspace? *Hint:* The first view first and the rest in the background; a full download took 8.1 s before the first screen. *Follow-up:* When is query-driven sync the better choice?
2. Why send operations rather than new values? *Hint:* Values computed from a stale view erase others' changes: 18 overwrites and 21 estimate points lost. *Follow-up:* Which operations can still conflict, and who decides?
3. What does rebasing pending mutations mean? *Hint:* The server's confirmed rows, with your unconfirmed operations replayed on top after every poke. *Follow-up:* How does the client know which operations the server has applied?
4. A user's edit flickers away and back. Why? *Hint:* A poke replaced the row before the edit was confirmed, in 311 renders of the model. *Follow-up:* What would you log to catch it in production?
5. Full bootstrap or query-driven sync? *Hint:* Full is instant afterwards; query-driven stored 14.9 MB instead of 75.0 MB but waited on 32.9 of 49 navigations. *Follow-up:* How do permissions change the answer?
6. How many rows per IndexedDB transaction? *Hint:* Hundreds: batches of 500 took 1.15 s and reads waited at most 11.5 ms. *Follow-up:* How do you resume a sync after the tab closes?
7. IndexedDB or SQLite on the origin private file system? *Hint:* IndexedDB is everywhere and simple; SQLite brings SQL queries and joins for a WebAssembly download and a worker. *Follow-up:* How do you migrate data already on devices?
8. How does a sync engine enforce permissions? *Hint:* The server filters every synced row and can take rows back; hiding them in the UI is not enough. *Follow-up:* What happens to a pending edit on a row the user just lost access to?

## Red flags

- Downloading the whole workspace before the first screen on a large account
- Sending the new value of a counter or list instead of the operation that changed it
- Replacing rows with each server poke while edits are pending
- One IndexedDB transaction per row, or one for the entire sync
- A sync cursor saved separately from the rows it describes
- Syncing rows the user is not allowed to see

## Challenges

1. **`rebase`**: given confirmed rows, pending mutations (`create`, `set`, `add` to a list, `inc`, `delete`) and a server delta with changed rows (`null` for deleted) and the last mutation id it applied, return the new confirmed rows, the mutations still pending, and the view: confirmed rows with pending mutations replayed. Skip mutations on rows that no longer exist, never add a list item twice, and never modify the inputs.
2. **`syncPlan`**: given the open queries and the queries already synced, decide which can be answered locally and which must go to the server. A synced query covers a new one on the same table when its filter is the same or broader; one with a limit covers only the same filter with an equal or smaller limit. A query fetched earlier in the plan counts as synced.

```bash
npx vitest run --config vitest.challenges.config.ts 99-sync-engines-and-client-databases
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-21/99-sync-engines-and-client-databases).

## Go further

- [Chapter 33](../../part-08/33-offline-sync-conflicts/) (offline sync and conflicts): queues, retries and conflict policies
- [Chapter 46](../../part-13/46-query-cache-and-invalidation/) (query cache and invalidation): the fetch-on-navigate model a sync engine replaces
- [Chapter 57](../../part-15/57-crdt-and-ot-basics/) (CRDT and OT basics): merging without an authoritative server
- [Chapter 96](../96-authorization-in-the-ui/) (authorization in the UI): revocation when the data already sits on the device
