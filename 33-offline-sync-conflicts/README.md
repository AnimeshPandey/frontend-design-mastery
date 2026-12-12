# 33 · Offline Sync & Conflicts

> Level: L5 · Part 8 · Builds on: 10, 32

> Outbox queue, idempotent replay, conflict count.

## The problem

Users edit data on trains, in lifts and on weak connections. Writes made offline must not be lost, must not be applied twice when the connection returns, and must not silently overwrite someone else's newer change. That takes an outbox of pending mutations, identifiers the server can deduplicate, and a way to surface conflicts instead of guessing.

## How it works

![Diagram](../assets/33-offline-sync-conflicts.svg)

`createOfflineSync()` keeps an outbox of `Mutation`s, each with an `idempotencyKey`, an `entityId`, the `baseVersion` the client edited and the new `value`. `setServer(entityId, version, value)` sets the server state, and `replay()` sends the outbox: a mutation whose `baseVersion` matches the server applies and bumps the version, one that does not is recorded as a `Conflict` holding both values, and a key already seen is counted in `duplicatesSkipped`. In the demo, ten offline writes replay to 9 applied and 1 conflict, a second replay applies nothing, and the outbox ends empty.

## The code

- [`createOfflineSync`](offline-sync-conflicts.ts)

## Run it

```bash
npx tsx 33-offline-sync-conflicts/demo.ts
npx vitest run 33-offline-sync-conflicts
```

<!-- demo-output:start -->
```text
SIMULATION: 10 offline writes — replay, conflict, idempotency
[1/3] Replay
pass    applied  conflicts  duplicatesSkipped
------  -------  ---------  -----------------
first   9        1          0                
second  0        0          0                
[2/3] Conflicts
  conflict count total: 1
  outbox remaining: 0
[3/3] What the numbers mean
  Idempotency keys prevent double apply; version mismatch → conflict UI.

RESULT: applied 9; conflicts 1; dup skipped on enqueue/replay.
        Outbox replays offline mutations once; conflicts surface by version.
```
<!-- demo-output:end -->

## Trade-offs

Last-write-wins is simple and loses data silently when two people edit the same field. Version checks catch the collision but need a conflict UI or a merge rule, and field-level merges or CRDTs avoid conflicts at a much higher implementation cost. An outbox needs persistent storage, so quotas and eviction matter, and replay must keep dependencies in order so a child is never created before its parent.

**Model limits:** an outbox replayed against one server with version checks; it omits automatic merging, several devices replaying at once and ordering problems between them.

## How it's done in production

- MDN [Background Synchronization API](https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API): retrying queued work when connectivity returns
- MDN [IndexedDB API](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API): where a persistent outbox actually lives
- MDN [Storage quotas and eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria): why an outbox can disappear
- web.dev [The Offline Cookbook](https://web.dev/articles/offline-cookbook): background sync and outbox patterns
- Stripe [Idempotent requests](https://docs.stripe.com/api/idempotent_requests): how a production API deduplicates retries
- Ink & Switch [Local-first software](https://www.inkandswitch.com/essay/local-first/): the case for owning data on the device

## Interview angle

1. How does offline optimistic UI differ from chapter 10's online version? *Hint:* Online optimistic UI rolls back on failure, while offline the change stays queued and must survive a reload until the server accepts it. *Follow-up:* What does the user see while the change is queued?
2. How do you order replayed mutations? *Hint:* Preserve per-entity order and dependencies, so a child is never sent before its parent and later edits do not overtake earlier ones. *Follow-up:* How do you represent dependencies in the outbox?
3. What happens when authentication expires while the user is offline? *Hint:* Keep the outbox, mark it as waiting for sign-in and replay after re-authentication instead of dropping or failing the writes. *Follow-up:* Which of their edits might be rejected after sign-in?
4. How do storage quotas affect an outbox? *Hint:* The outbox competes with other storage and can be evicted, so cap its size, compact edits to the same field and warn the user. *Follow-up:* What do you drop first when space runs out?
5. What are idempotency keys, and who generates them? *Hint:* A unique key per logical operation, generated on the client when the user acts, lets the server ignore a retried request. *Follow-up:* How long does the server remember a key?
6. What conflict UI patterns would you offer? *Hint:* Show both versions and let the user choose, merge field by field when it is safe, or keep the server value and offer to reapply theirs. *Follow-up:* When is automatic merge unsafe?
7. What does the Background Sync API give you, and what does it not? *Hint:* It retries a registered task when connectivity returns, but support is limited and it does not resolve conflicts or ordering for you. *Follow-up:* What is your fallback where it is unsupported?
8. How do you handle a replay that fails halfway through? *Hint:* Track each mutation's status, remove only acknowledged ones and retry the rest with their original idempotency keys. *Follow-up:* How does the demo's second replay prove idempotency?

## Red flags

- Retrying a write without an idempotency key, which double-applies on a flaky link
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

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/33-offline-sync-conflicts).

## Go further

- [Chapter 10](../10-optimistic-ui/) (optimistic UI): the online counterpart of the outbox
- [Chapter 28](../28-realtime-transport/) (realtime transport): ordering and gap fill for incoming events
- [Chapter 32](../32-service-worker-cache/) (service worker cache): offline reads that pair with offline writes
- [Chapter 15](../15-undo-redo/) (undo and redo): why undo across synced edits is hard
