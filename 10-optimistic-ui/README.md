# 10 · Optimistic UI

> Paint the success state at t=0; confirm on RTT or rollback to the exact snapshot.

## The problem

A like button that waits 200 ms RTT feels broken. Optimistic UI updates local state immediately, sends the request, then **confirms** or **rolls back**. Without snapshots, failure leaves the UI lying — or worse, double-applies on retry.

## How it works

![Diagram](../assets/10-optimistic-ui.svg)

`OptimisticQueue<S>`:

- `apply(id, next)` — store snapshot, set state to `next` immediately
- `confirm(id)` — drop snapshot; keep current state
- `rollback(id)` — restore exact pre-apply snapshot

Demo contrasts optimistic paint at 0 ms vs pessimistic paint at RTT, plus a failed like rollback.

## The code

- [`OptimisticQueue`](optimistic-ui.ts) — apply / confirm / rollback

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

## How it's done in production

- Relay / Facebook eng blogs on optimistic updates
- Linear-style UX: assume success, toast on failure
- Track rollback rate as a product metric

## Interview angle

1. When is optimistic UI worth the complexity? *Follow-up:* When is it wrong?
2. Design rollback for failed “like”.
3. Out-of-order server acks — how do you reconcile?
4. How do you keep a11y announcements correct during optimistic flips?
5. Optimistic create with temporary client ids — migration to server ids?
6. Contrast with offline-first queues.
7. How do you prevent double-submit while optimistic?
8. Metrics: track rollback rate — why?

## Red flags

- Optimistic delete without undo / error toast
- Confirming out-of-order without a merge strategy
- No snapshot — “rollback” that recomputes wrong state

## Challenges

1. **`OrderedOptimisticQueue`** — out-of-order confirm without clobbering newer state.
2. **confirm + merge hook** — merge server payload on confirm.

```bash
npx vitest run --config vitest.challenges.config.ts 10-optimistic-ui
```

## Go further

- Chapter 08 races — generation-safe confirms
- Chapter 09 normalize entities before optimistic patches
