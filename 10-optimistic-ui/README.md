# 10 · Optimistic UI

> Level: L4 · Part 2 · Builds on: 08, 09

> Paint the success state at t=0; confirm on RTT or rollback to the exact snapshot.

## The problem

A like button that waits 200 ms RTT feels broken. Optimistic UI updates local state immediately, sends the request, then **confirms** or **rolls back**. Without snapshots, a failure leaves the UI showing state that is not true, or applies the change twice on retry.

## How it works

![Diagram](../assets/10-optimistic-ui.svg)

`OptimisticQueue<S>`:

- `apply(id, next)`: store snapshot, set state to `next` immediately
- `confirm(id)`: drop snapshot; keep current state
- `rollback(id)`: restore exact pre-apply snapshot

Demo contrasts optimistic paint at 0 ms vs pessimistic paint at RTT, plus a failed like rollback.

Server truth wins over client truth: optimistic state is a guess until the response arrives. Optimistic concurrency adds a version or ETag to each write so the server rejects an edit made against stale data (HTTP 412) instead of overwriting a newer one.

## The code

- [`OptimisticQueue`](optimistic-ui.ts): apply / confirm / rollback

## Run it

```bash
npx tsx 10-optimistic-ui/demo.ts
npx vitest run 10-optimistic-ui
```

<!-- demo-output:start -->
```text
SIMULATION: like button; network RTT 200 ms on fake clock
[1/3] Paint time: optimistic vs pessimistic; rollback restores snapshot
path                 UI paint at ms  liked after  count
-------------------  --------------  -----------  -----
optimistic apply     0               true         11   
optimistic confirm   200             true         11   
pessimistic wait     200             true         11   
rollback after fail  0               false        10   
[2/3] What changed
  Optimistic painted at t=0 and confirmed at RTT; pessimistic waited RTT to paint.
  Failed like rolled back from 11 → 10 (exact snapshot).
[3/3] What the numbers mean
  Optimism buys instant UI; you must own confirm + rollback.

RESULT: optimistic paint 0 ms / confirm 200 ms; pessimistic paint 200 ms.
        Rollback restores the pre-apply snapshot exactly.
```
<!-- demo-output:end -->

**Experiment:** Apply two likes without confirming the first. What should `rollback("like-1")` restore?

## Trade-offs

| | Optimistic | Pessimistic |
|---|---|---|
| Feel | Instant | Waits for server |
| Complexity | Snapshots, ordering, conflicts | Simpler |
| Bad fit | Payments, irreversible deletes without undo | High-trust low-latency LAN apps |

Optimistic updates trade correctness risk for perceived speed: you now own rollback, ordering and duplicate-submit protection. Watch the rollback rate; if it climbs, the optimism is lying to users and a pessimistic flow is the honest choice.

**Model limits:** one queue of whole-state snapshots with instant confirm or rollback; it omits overlapping writes to the same entity that resolve out of order, retries and server-side merges.

## How it's done in production

- Relay / Facebook eng blogs on optimistic updates
- Linear-style UX: assume success, toast on failure
- Track rollback rate as a product metric
- React docs [`useOptimistic`](https://react.dev/reference/react/useOptimistic): the framework primitive for the same idea
- TanStack Query [optimistic updates](https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates): snapshot, mutate, roll back on error
- Apollo Client [optimistic UI](https://www.apollographql.com/docs/react/performance/optimistic-ui): optimistic responses layered over the cache

## Interview angle

1. When is optimistic UI worth the complexity? *Hint:* When failure is rare, the action is reversible and latency is noticeable, as with likes, toggles and reordering. *Follow-up:* When is it wrong?
2. Design rollback for failed "like". *Hint:* Snapshot the prior state on apply and, on failure, restore that snapshot and show a short error so the UI never keeps a lie. *Follow-up:* What if two likes are in flight and only the first fails?
3. How do you reconcile server acks that arrive out of order? *Hint:* Tag each mutation with an id and sequence number and apply confirms in order, so a late ack cannot overwrite newer state. *Follow-up:* How does the ordered queue in the first challenge decide?
4. How do you keep a11y announcements correct during optimistic flips? *Hint:* Announce the settled state through a polite live region and announce rollbacks, so screen reader users are never told something untrue. *Follow-up:* Would you announce the optimistic flip itself at all?
5. How do you move an optimistic create from a temporary client id to the server id? *Hint:* Show the item under a temporary id, swap in the server id on confirm and remap references such as selection and list order. *Follow-up:* How do you keep the DOM node stable across the id swap?
6. How does optimistic UI differ from an offline-first outbox? *Hint:* Optimistic UI assumes the network answers soon and rolls back on failure, while an outbox persists intent and replays it after reconnecting. *Follow-up:* Where do idempotency keys belong in each approach?
7. How do you prevent double-submit while optimistic? *Hint:* Ignore or disable the control while an operation with that id is pending, and make the server request idempotent. *Follow-up:* Why is a client-side flag alone not enough?
8. Why track the rollback rate as a metric? *Hint:* A rising rollback rate means users saw state that was not true, so it measures the real cost of optimism. *Follow-up:* What rollback rate would make you switch to a pessimistic flow?

## Red flags

- Optimistic delete without undo / error toast
- Confirming out-of-order without a merge strategy
- No snapshot, so "rollback" recomputes the wrong state
- Leaving the control enabled so rapid taps double-submit the same mutation

## Challenges

1. **`OrderedOptimisticQueue`**: out-of-order confirm without clobbering newer optimistic state.
2. **`OptimisticQueue`**: extend `confirm(id, { server, merge })` so a merge hook folds the server payload into local state.

```bash
npx vitest run --config vitest.challenges.config.ts 10-optimistic-ui
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/10-optimistic-ui).

## Go further

- [Chapter 08](../08-abort-races-and-stale/) races: generation-safe confirms
- [Chapter 09](../09-normalized-cache/) normalize entities before optimistic patches
