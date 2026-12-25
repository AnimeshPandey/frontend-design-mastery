# 33 · Offline Sync & Conflicts

> Level: L5 · Part 8 · Builds on: 10, 32

> Outbox queue, idempotent replay, conflict count.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/33-offline-sync-conflicts/). Bug cases on this topic: [SPA OAuth: PKCE, Silent Refresh, and Tab Sync](https://frontendcasebook.com/oauth-pkce-spa-session/), [Offline Queue When Tab Returns](https://frontendcasebook.com/offline-queue-sync/), [IndexedDB for Offline Read Models](https://frontendcasebook.com/indexeddb-offline-cache/), [Version Fields for Optimistic Lock](https://frontendcasebook.com/optimistic-lock-version/).
<!-- casebook:end -->

## The problem

Users edit data on trains, in lifts and on weak connections. Writes made offline must not be lost, must not be applied twice when the connection returns, and must not silently overwrite someone else's newer change. That takes an outbox of pending mutations, identifiers the server can deduplicate, and a way to surface conflicts instead of guessing.

## How it works

![Diagram: outbox, then replay, then conflict](diagram.svg)

`createOfflineSync()` keeps an outbox of `Mutation`s, each with an `idempotencyKey`, an `entityId`, the `baseVersion` the client edited and the new `value`. `setServer(entityId, version, value)` sets the server state, and `replay()` sends the outbox: a mutation whose `baseVersion` matches the server applies and bumps the version, one that does not is recorded as a `Conflict` holding both values, and one whose key the server already applied is counted in `duplicatesSkipped`; `enqueue()` drops a key already waiting in the outbox. In the demo, ten offline writes replay to 9 applied and 1 conflict, a second replay skips the retried key and applies nothing, and the outbox ends empty.

The third comparison asks how long offline costs and how fine the version check should be. A user makes 30 edits on a table of 200 records with 8 fields each, while teammates make 60 edits an hour; a few records are hot, so edits cluster. Autosaving while the user typed queued 159 writes, and keeping only the latest write per field compacted them to 30. After 15 minutes offline, a version per record flagged 4 of the 30 writes as conflicts and a version per field 1. After 1 hour it was 11 against 1: ten of the record-level conflicts were teammates editing other fields of the same record, which a version per field lets through. After 8 hours, 28 against 11, and after 3 days 30 against 25, when most of the user's fields had been changed by someone else too.

## The code

- [`createOfflineSync`](offline-sync-conflicts.ts)

## Run it

```bash
npx tsx chapters/part-08/33-offline-sync-conflicts/demo.ts
npx vitest run 33-offline-sync-conflicts
```

<!-- demo-output:start -->
```text
SIMULATION: 10 offline writes — replay, conflict, idempotency
[1/3] Replay
pass    applied  conflicts  duplicatesSkipped
------  -------  ---------  -----------------
first   9        1          0
second  0        0          1
[2/3] Conflicts
  conflict count total: 1
  outbox remaining: 0
[3/3] 30 offline edits on 200 records of 8 fields while the team makes 60 edits an hour
offline for  autosaves queued  writes after compaction  conflicts, version per record  conflicts, version per field
-----------  ----------------  -----------------------  -----------------------------  ----------------------------
15 min       159               30                       4                              1
1 h          159               30                       11                             1
8 h          159               30                       28                             11
72 h         159               30                       30                             25

RESULT: applied 9; conflicts 1; dup skipped on enqueue/replay.
        Outbox replays offline mutations once; conflicts surface by version.
        159 autosaves compacted to 30 writes; after 1 h offline a record version flagged 11 conflicts and a field version 1; after 8 h 28 and 11; after 3 days 30 and 25.
```
<!-- demo-output:end -->

## Trade-offs

Last-write-wins is simple and loses data silently when two people edit the same field. Version checks catch the collision but need a conflict UI or a merge rule, and field-level merges or CRDTs avoid most conflicts at a much higher implementation cost. An outbox needs persistent storage, so quotas and eviction matter, and replay must keep dependencies in order so a child is never created before its parent.

Version the unit people actually edit: a record version turns every concurrent edit of a busy record into a question for the user, many of them false alarms. Conflicts also grow with time offline, so long offline sessions need a review screen rather than one dialog per write.

**Model limits:** an outbox replayed against one server with version checks; it omits automatic merging, several devices replaying at once and ordering problems between them. The duration comparison treats every teammate edit during the offline window as a conflict on that record or field, and ignores edits two people make to the same field with the same value.

## How it's done in production

- MDN [Background Synchronization API](https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API): retrying queued work when connectivity returns, in Chromium-based browsers only
- MDN [IndexedDB API](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API): where a persistent outbox actually lives
- MDN [Storage quotas and eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria): why an outbox can disappear
- web.dev [The Offline Cookbook](https://web.dev/articles/offline-cookbook): background sync and outbox patterns
- Stripe [Idempotent requests](https://docs.stripe.com/api/idempotent_requests): how a production API deduplicates retries
- Ink & Switch [Local-first software](https://www.inkandswitch.com/essay/local-first/): the case for owning data on the device

## Interview angle

1. How does offline optimistic UI differ from chapter 10's online version? *Hint:* Online, a failed write rolls back; offline, the change stays queued and must survive a reload until the server accepts it. *Follow-up:* What does the user see while it is queued?
2. Why compact the outbox before replaying it? *Hint:* Autosave queued 159 writes for 30 edits; keeping the latest write per field sent 30, with less storage and replay time. *Follow-up:* When can you not compact two writes?
3. Should the version check be per record or per field? *Hint:* After 1 hour offline a record version flagged 11 conflicts and a field version 1; the other 10 were teammates editing different fields. *Follow-up:* What does a field version cost on the server?
4. How does time offline change conflicts? *Hint:* Field-level conflicts went from 1 after 15 minutes to 11 after 8 hours and 25 after 3 days, of 30 writes. *Follow-up:* How would you present 25 conflicts at once?
5. What are idempotency keys, and who generates them? *Hint:* A key per user action, made on the client, lets the server ignore a retry: the demo's second replay applied nothing. *Follow-up:* How long does the server remember a key?
6. How do you order replayed mutations? *Hint:* Keep per-entity order and dependencies so a child is never sent before its parent (challenge 2 builds the ordered outbox). *Follow-up:* How do you represent dependencies in the outbox?
7. What conflict UI would you offer? *Hint:* Show both versions and let the user choose, merge field by field when safe, or keep the server value and offer to reapply theirs; last-write-wins hides the conflict (challenge 1). *Follow-up:* When is an automatic merge unsafe?
8. What happens when authentication expires while the user is offline? *Hint:* Keep the outbox, mark it as waiting for sign-in and replay after re-authentication instead of failing the writes. *Follow-up:* Which edits might the server reject after sign-in?

## Red flags

- Retrying a write without an idempotency key, which can double-apply on a flaky link
- Overwriting server state with last-write-wins on data users care about
- Keeping the outbox only in memory, so a reload loses queued work
- Replaying mutations out of dependency order
- Ignoring storage quotas and expired auth when replaying

## Challenges

1. **`createLwwSync`**: last-write-wins by timestamp, so the newer `ts` replaces the server value.
2. **`createDependentOutbox`**: `replayOrder()` returns parents before the children that depend on them.

```bash
npx vitest run --config vitest.challenges.config.ts 33-offline-sync-conflicts
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-08/33-offline-sync-conflicts).

## Go further

- [Chapter 10](../../part-02/10-optimistic-ui/) (optimistic UI): the online counterpart of the outbox
- [Chapter 28](../../part-06/28-realtime-transport/) (realtime transport): ordering and gap fill for incoming events
- [Chapter 32](../32-service-worker-cache/) (service worker cache): offline reads that pair with offline writes
- [Chapter 15](../../part-03/15-undo-redo/) (undo and redo): why undo across synced edits is hard
